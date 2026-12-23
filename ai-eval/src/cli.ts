#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { ask, type ModelReply } from "./client.ts";
import { extractCode } from "./extract.ts";
import { gradeCoding, type CodingGrade } from "./grade-coding.ts";
import { judgeReview, type JudgeRecord } from "./judge.ts";
import { JUDGE_MODEL, MODELS, costUsd, findModel } from "./models.ts";
import { CODING_SYSTEM, REVIEW_SYSTEM, codingPrompt, reviewPrompt } from "./prompts.ts";
import { renderReport, type RunData } from "./report.ts";
import { agreement } from "./score.ts";
import { ROOT, TASKS, listJson, readJson, runDir, writeJson } from "./store.ts";
import { loadCodingTasks, loadReviewTasks, type CodingTask, type ReviewTask } from "./tasks.ts";

const HELP = `ai-eval: compare Claude models on coding tasks (hidden tests) and code reviews (rubric judge).

Usage:
  node src/cli.ts validate                      Check every reference solution passes its hidden tests,
                                                and an empty module fails them (no API calls)
  node src/cli.ts run [--run-id ID] [--models a,b] [--only coding|review]
                                                Ask each model every task, grade, judge, write the report.
                                                Replies are saved, so a re-run only asks what is missing.
  node src/cli.ts report --run-id ID            Rebuild report.md from saved results
  node src/cli.ts labels --run-id ID            Write labels.csv for a human to grade the judge's calls
  node src/cli.ts agreement --run-id ID         Compare the filled-in labels.csv with the judge

Models: ${MODELS.map((m) => m.id).join(", ")} (judge: ${JUDGE_MODEL})
Credentials: ANTHROPIC_API_KEY, or a profile from \`ant auth login\`.`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    "run-id": { type: "string" },
    models: { type: "string" },
    only: { type: "string" },
    concurrency: { type: "string", default: "3" },
    help: { type: "boolean", short: "h" },
  },
});

const command = positionals[0];
if (values.help || !command) {
  console.log(HELP);
  process.exit(command ? 0 : 1);
}

const coding = loadCodingTasks(TASKS);
const review = loadReviewTasks(TASKS);

async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await fn(item);
  }));
}

function validate(): void {
  const refs = new Map(coding.map((t) => [t.id, readFileSync(join(t.dir, "reference.ts"), "utf8")]));
  const good = gradeCoding(coding, refs, join(ROOT, ".work", "validate-reference"));
  const empty = new Map(coding.map((t) => [t.id, `export const ${t.export} = (..._args: unknown[]): never => { throw new Error("not implemented"); };\n`]));
  const bad = gradeCoding(coding, empty, join(ROOT, ".work", "validate-empty"));
  let ok = true;
  for (const [i, t] of coding.entries()) {
    const g = good[i]!, b = bad[i]!;
    const refOk = g.outcome === "pass";
    // A stub that always throws passes only the "rejects ..." tests, so it must fail at least one.
    const bites = b.passed < b.total;
    if (!refOk || !bites) ok = false;
    console.log(`${refOk && bites ? "OK  " : "FAIL"} ${t.id}: reference ${g.passed}/${g.total}, throwing stub ${b.passed}/${b.total}`);
    if (!refOk) for (const f of g.failures) console.log(`       ${f}`);
  }
  for (const t of review) console.log(`OK   ${t.id}: ${t.defects.length} expected defects`);
  if (!ok) process.exit(1);
  console.log(`\n${coding.length} coding tasks and ${review.length} review tasks are valid.`);
}

async function run(runId: string): Promise<void> {
  const dir = runDir(runId);
  const models = values.models ? values.models.split(",").map((m) => findModel(m.trim()).id) : MODELS.map((m) => m.id);
  const only = values.only;
  if (only && only !== "coding" && only !== "review") throw new Error("--only must be coding or review");
  const limit = Number(values.concurrency);

  type Job = { model: string; task: CodingTask | ReviewTask };
  const jobs: Job[] = [];
  for (const model of models) {
    if (only !== "review") for (const task of coding) jobs.push({ model, task });
    if (only !== "coding") for (const task of review) jobs.push({ model, task });
  }
  const pending = jobs.filter((j) => !existsSync(join(dir, "responses", j.model, `${j.task.id}.json`)));
  console.log(`${jobs.length} model replies needed, ${jobs.length - pending.length} already saved, asking for ${pending.length}.`);
  await pool(pending, limit, async ({ model, task }) => {
    const reply = task.kind === "coding"
      ? await ask(model, task.id, CODING_SYSTEM, codingPrompt(task))
      : await ask(model, task.id, REVIEW_SYSTEM, reviewPrompt(task));
    // Failed calls are not saved, so the next run retries them.
    if (reply.error) console.log(`  ${model} ${task.id}: ${reply.error}`);
    else writeJson(join(dir, "responses", model, `${task.id}.json`), reply);
    console.log(`  ${model} ${task.id}: ${reply.error ? "error" : `${reply.stopReason}, ${reply.outputTokens} output tokens`}`);
  });

  for (const model of models) {
    if (only !== "review") {
      const solutions = new Map(coding.map((t) => {
        const p = join(dir, "responses", model, `${t.id}.json`);
        return [t.id, existsSync(p) ? extractCode(readJson<ModelReply>(p).text) : null];
      }));
      writeJson(join(dir, "grades", `${model}.json`), gradeCoding(coding, solutions, join(ROOT, ".work", runId, model)));
    }
    if (only !== "coding") {
      await pool(review, limit, async (task) => {
        const out = join(dir, "judge", model, `${task.id}.json`);
        const p = join(dir, "responses", model, `${task.id}.json`);
        if (existsSync(out) || !existsSync(p)) return;
        const rec = await judgeReview(model, task, readJson<ModelReply>(p).text);
        if (rec.error) console.log(`  judge ${model} ${task.id}: ${rec.error}`);
        else writeJson(out, rec);
      });
    }
  }
  report(runId);
}

function load(runId: string): RunData {
  const dir = runDir(runId);
  if (!existsSync(dir)) throw new Error(`No results for run ${runId}`);
  const models = MODELS.map((m) => m.id).filter((m) => existsSync(join(dir, "responses", m)));
  const replies = new Map<string, ModelReply[]>();
  const grades = new Map<string, CodingGrade[]>();
  const judged = new Map<string, JudgeRecord[]>();
  for (const m of models) {
    replies.set(m, listJson(join(dir, "responses", m)).map((f) => readJson<ModelReply>(join(dir, "responses", m, f))));
    const g = join(dir, "grades", `${m}.json`);
    grades.set(m, existsSync(g) ? readJson<CodingGrade[]>(g) : []);
    judged.set(m, listJson(join(dir, "judge", m)).map((f) => readJson<JudgeRecord>(join(dir, "judge", m, f))));
  }
  return { runId, models, coding, review, replies, grades, judged };
}

function report(runId: string): void {
  const data = load(runId);
  const out = join(runDir(runId), "report.md");
  writeFileSync(out, renderReport(data));
  const spend = [...data.replies.entries()].reduce((n, [m, rs]) => n + rs.reduce((k, r) => k + costUsd(findModel(m), r.inputTokens, r.outputTokens), 0), 0)
    + [...data.judged.values()].flat().reduce((k, r) => k + costUsd(findModel(r.judgeModel), r.inputTokens, r.outputTokens), 0);
  console.log(`Wrote ${out} (API spend for this run: $${spend.toFixed(2)})`);
}

const csvCell = (s: string) => `"${s.replace(/"/g, '""').replace(/\s+/g, " ")}"`;

function labels(runId: string): void {
  const data = load(runId);
  const rows = ["model,task,defect,judge_found,judge_evidence,human_found,notes"];
  for (const m of data.models) {
    for (const rec of data.judged.get(m) ?? []) {
      for (const e of rec.result?.expected ?? []) {
        rows.push([m, rec.taskId, e.id, e.found ? "yes" : "no", csvCell(e.evidence), "", ""].join(","));
      }
    }
  }
  const out = join(runDir(runId), "labels.csv");
  if (existsSync(out)) throw new Error(`${out} already exists; delete it first so human grades are never overwritten`);
  writeFileSync(out, rows.join("\n") + "\n");
  console.log(`Wrote ${out}: ${rows.length - 1} judge calls to check. Read each review in responses/ and fill human_found with yes or no.`);
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  for (const line of text.split("\n").filter((l) => l.trim())) {
    const cells: string[] = [];
    let cur = "", q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i]!;
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ",") { cells.push(cur); cur = ""; }
      else cur += c;
    }
    cells.push(cur);
    rows.push(cells);
  }
  return rows;
}

function agreementCmd(runId: string): void {
  const [header, ...rows] = parseCsv(readFileSync(join(runDir(runId), "labels.csv"), "utf8"));
  const col = (n: string) => header!.indexOf(n);
  const graded = rows.filter((r) => /^(yes|no)$/i.test(r[col("human_found")] ?? ""));
  const pairs = graded.map((r) => ({ judge: r[col("judge_found")] === "yes", human: r[col("human_found")]!.toLowerCase() === "yes" }));
  const a = agreement(pairs);
  const result = { gradedByHuman: a.n, totalJudgeCalls: rows.length, agree: a.agree, agreementRate: Number(a.rate.toFixed(3)), cohensKappa: Number(a.kappa.toFixed(3)) };
  writeJson(join(runDir(runId), "agreement.json"), result);
  console.log(result);
  const disagreements = graded.filter((r) => (r[col("judge_found")] === "yes") !== (r[col("human_found")]!.toLowerCase() === "yes"));
  for (const r of disagreements) console.log(`  disagree: ${r[col("model")]} ${r[col("task")]} ${r[col("defect")]} judge=${r[col("judge_found")]} human=${r[col("human_found")]}`);
  report(runId);
}

const today = new Date().toISOString().slice(0, 10);
try {
  if (command === "validate") validate();
  else if (command === "run") await run(values["run-id"] ?? today);
  else if (command === "report") report(values["run-id"] ?? today);
  else if (command === "labels") labels(values["run-id"] ?? today);
  else if (command === "agreement") agreementCmd(values["run-id"] ?? today);
  else {
    console.error(HELP);
    process.exit(1);
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
