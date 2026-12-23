import type { CodingGrade } from "./grade-coding.ts";
import type { JudgeRecord } from "./judge.ts";
import type { ReviewTask } from "./tasks.ts";

export interface CodingSummary {
  tasksPassed: number;
  tasks: number;
  testsPassed: number;
  tests: number;
}

export function summarizeCoding(grades: CodingGrade[]): CodingSummary {
  return {
    tasksPassed: grades.filter((g) => g.outcome === "pass").length,
    tasks: grades.length,
    testsPassed: grades.reduce((n, g) => n + g.passed, 0),
    tests: grades.reduce((n, g) => n + g.total, 0),
  };
}

export interface ReviewSummary {
  defectsFound: number;
  defects: number;
  criticalFound: number;
  critical: number;
  falsePositives: number;
  validExtras: number;
  nits: number;
  judgeErrors: number;
}

export function summarizeReview(records: JudgeRecord[], tasks: ReviewTask[]): ReviewSummary {
  const s: ReviewSummary = { defectsFound: 0, defects: 0, criticalFound: 0, critical: 0, falsePositives: 0, validExtras: 0, nits: 0, judgeErrors: 0 };
  for (const task of tasks) {
    const rec = records.find((r) => r.taskId === task.id);
    s.defects += task.defects.length;
    s.critical += task.defects.filter((d) => d.severity === "critical").length;
    if (!rec?.result) {
      s.judgeErrors++;
      continue;
    }
    for (const d of task.defects) {
      const hit = rec.result.expected.find((e) => e.id === d.id)?.found === true;
      if (hit) {
        s.defectsFound++;
        if (d.severity === "critical") s.criticalFound++;
      }
    }
    for (const f of rec.result.other_findings) {
      if (f.verdict === "false_positive") s.falsePositives++;
      else if (f.verdict === "valid") s.validExtras++;
      else s.nits++;
    }
  }
  return s;
}

/** Share of items where judge and human agree, and Cohen's kappa (agreement beyond chance). */
export function agreement(pairs: Array<{ judge: boolean; human: boolean }>): { n: number; agree: number; rate: number; kappa: number } {
  const n = pairs.length;
  if (n === 0) return { n: 0, agree: 0, rate: 0, kappa: 0 };
  const agree = pairs.filter((p) => p.judge === p.human).length;
  const po = agree / n;
  const pj = pairs.filter((p) => p.judge).length / n;
  const ph = pairs.filter((p) => p.human).length / n;
  const pe = pj * ph + (1 - pj) * (1 - ph);
  const kappa = pe === 1 ? 1 : (po - pe) / (1 - pe);
  return { n, agree, rate: po, kappa };
}

export const pct = (a: number, b: number) => (b === 0 ? "n/a" : `${Math.round((a / b) * 100)}%`);
