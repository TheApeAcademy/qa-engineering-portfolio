import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ModelReply } from "./client.ts";
import type { CodingGrade } from "./grade-coding.ts";
import type { JudgeRecord } from "./judge.ts";
import { JUDGE_MODEL, costUsd, findModel } from "./models.ts";
import { pct, summarizeCoding, summarizeReview } from "./score.ts";
import { readJson, runDir } from "./store.ts";
import type { CodingTask, ReviewTask } from "./tasks.ts";

export interface RunData {
  runId: string;
  models: string[];
  coding: CodingTask[];
  review: ReviewTask[];
  replies: Map<string, ModelReply[]>;
  grades: Map<string, CodingGrade[]>;
  judged: Map<string, JudgeRecord[]>;
}

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

const row = (cells: Array<string | number>) => `| ${cells.join(" | ")} |`;

export function renderReport(d: RunData): string {
  const label = (m: string) => findModel(m).label;
  const out: string[] = [];
  out.push(`# AI evaluation report: run ${d.runId}`, "");
  out.push(
    `${d.models.length} Claude models, each given the same ${d.coding.length} coding tasks and ${d.review.length} code-review tasks, one attempt each, effort \`medium\`. ` +
      `Coding answers are graded by hidden unit tests the model never saw. Reviews are graded against an answer key of planted defects by a judge model (${JUDGE_MODEL}, effort \`high\`), and the judge's calls are checked by a human in \`labels.csv\`.`,
    "",
  );

  out.push("## Summary", "");
  out.push(row(["Model", "Coding tasks fully passed", "Hidden tests passed", "Planted defects found", "Critical defects found", "False positives", "Model cost (USD)", "Median latency"]));
  out.push(row(["---", "---", "---", "---", "---", "---", "---", "---"]));
  for (const m of d.models) {
    const c = summarizeCoding(d.grades.get(m) ?? []);
    const r = summarizeReview(d.judged.get(m) ?? [], d.review);
    const replies = d.replies.get(m) ?? [];
    const cost = replies.reduce((n, x) => n + costUsd(findModel(m), x.inputTokens, x.outputTokens), 0);
    out.push(row([
      label(m),
      `${c.tasksPassed}/${c.tasks} (${pct(c.tasksPassed, c.tasks)})`,
      `${c.testsPassed}/${c.tests} (${pct(c.testsPassed, c.tests)})`,
      `${r.defectsFound}/${r.defects}`,
      `${r.criticalFound}/${r.critical}`,
      r.falsePositives,
      `$${cost.toFixed(3)}`,
      `${(median(replies.map((x) => x.latencyMs)) / 1000).toFixed(1)} s`,
    ]));
  }
  const judgeCost = [...d.judged.values()].flat().reduce((n, x) => n + costUsd(findModel(x.judgeModel), x.inputTokens, x.outputTokens), 0);
  out.push("", `Judge cost: $${judgeCost.toFixed(3)}.`, "");

  const refusals = [...d.replies.values()].flat().filter((r) => r.stopReason !== "end_turn");
  if (refusals.length) {
    out.push("Replies that did not end normally:", "");
    for (const r of refusals) out.push(`- ${label(r.model)} on ${r.taskId}: stop reason \`${r.stopReason}\``);
    out.push("");
  }

  out.push("## Coding tasks: hidden tests passed", "");
  out.push(row(["Task", "What it probes", ...d.models.map(label)]));
  out.push(row(["---", "---", ...d.models.map(() => "---")]));
  for (const t of d.coding) {
    out.push(row([t.title, t.focus, ...d.models.map((m) => {
      const g = d.grades.get(m)?.find((x) => x.taskId === t.id);
      if (!g) return "not run";
      if (g.outcome === "no-code") return "no code";
      if (g.outcome === "load-error") return `0/${g.total} (did not load)`;
      return g.outcome === "pass" ? `**${g.passed}/${g.total}**` : `${g.passed}/${g.total}`;
    })]));
  }
  out.push("");

  const failing = d.models.flatMap((m) => (d.grades.get(m) ?? []).filter((g) => g.outcome !== "pass").map((g) => ({ m, g })));
  if (failing.length) {
    out.push("### What failed", "");
    for (const { m, g } of failing) {
      out.push(`- **${label(m)}, ${g.taskId}:** ${g.failures.slice(0, 3).join("; ")}${g.failures.length > 3 ? `; and ${g.failures.length - 3} more` : ""}`);
    }
    out.push("");
  }

  out.push("## Code review: planted defects found", "");
  out.push(row(["Task", "Planted defect", "Severity", ...d.models.map(label)]));
  out.push(row(["---", "---", "---", ...d.models.map(() => "---")]));
  for (const t of d.review) {
    for (const def of t.defects) {
      out.push(row([t.title, def.id, def.severity, ...d.models.map((m) => {
        const rec = d.judged.get(m)?.find((x) => x.taskId === t.id);
        if (!rec?.result) return "not judged";
        return rec.result.expected.find((e) => e.id === def.id)?.found ? "found" : "**missed**";
      })]));
    }
  }
  out.push("");
  out.push(row(["Other findings per model", "Valid extra defects", "False positives", "Nits"]));
  out.push(row(["---", "---", "---", "---"]));
  for (const m of d.models) {
    const r = summarizeReview(d.judged.get(m) ?? [], d.review);
    out.push(row([label(m), r.validExtras, r.falsePositives, r.nits]));
  }
  out.push("");

  const agreementPath = join(runDir(d.runId), "agreement.json");
  out.push("## Is the judge right?", "");
  if (existsSync(agreementPath)) {
    const a = readJson<{ gradedByHuman: number; totalJudgeCalls: number; agree: number; agreementRate: number; cohensKappa: number }>(agreementPath);
    out.push(`A human re-graded ${a.gradedByHuman} of the judge's ${a.totalJudgeCalls} found/missed calls against the same answer key. They agreed on ${a.agree} (${Math.round(a.agreementRate * 100)}%), Cohen's kappa ${a.cohensKappa}. See \`labels.csv\` for every call and the disagreements.`, "");
  } else {
    out.push("Not yet checked. Run `node src/cli.ts labels`, fill in `human_found` in `labels.csv`, then run `node src/cli.ts agreement`. Until then, treat the review numbers as the judge's opinion.", "");
  }

  out.push("## Limits of this run", "");
  out.push(
    "- One attempt per model per task, so a single lucky or unlucky answer moves a score. Repeat runs before treating small gaps as real.",
    `- ${d.coding.length} coding and ${d.review.length} review tasks is a small set, written to probe edge cases and validation, not to measure general coding ability.`,
    "- The hidden tests check the written specification. Every reference solution passes them, and a stub that always throws fails them (`node src/cli.ts validate`).",
    "- The review judge is itself a model; the human check above is what makes its numbers trustworthy.",
    "",
  );
  return out.join("\n");
}
