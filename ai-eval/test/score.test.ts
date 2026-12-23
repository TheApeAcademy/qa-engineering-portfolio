import { describe, expect, it } from "vitest";
import type { JudgeRecord } from "../src/judge.ts";
import { costUsd, findModel } from "../src/models.ts";
import { agreement, pct, summarizeCoding, summarizeReview } from "../src/score.ts";
import type { ReviewTask } from "../src/tasks.ts";

const task: ReviewTask = {
  kind: "review", id: "t1", title: "T", focus: "f", dir: "", code: "", context: "",
  defects: [
    { id: "a", summary: "", severity: "critical" },
    { id: "b", summary: "", severity: "high" },
  ],
};
const rec = (found: [boolean, boolean], other: Array<"valid" | "false_positive" | "nit">): JudgeRecord => ({
  model: "m", taskId: "t1", judgeModel: "j", inputTokens: 0, outputTokens: 0,
  result: {
    expected: [{ id: "a", found: found[0], evidence: "" }, { id: "b", found: found[1], evidence: "" }],
    other_findings: other.map((verdict) => ({ summary: "", verdict, reason: "" })),
  },
});

describe("summarizeCoding", () => {
  it("counts fully passed tasks and individual tests", () => {
    expect(summarizeCoding([
      { taskId: "x", outcome: "pass", passed: 3, total: 3, failures: [] },
      { taskId: "y", outcome: "fail", passed: 1, total: 4, failures: ["f"] },
      { taskId: "z", outcome: "no-code", passed: 0, total: 2, failures: [] },
    ])).toEqual({ tasksPassed: 1, tasks: 3, testsPassed: 4, tests: 9 });
  });
});

describe("summarizeReview", () => {
  it("counts found defects, critical hits and other findings", () => {
    const s = summarizeReview([rec([true, false], ["valid", "false_positive", "false_positive", "nit"])], [task]);
    expect(s).toMatchObject({ defectsFound: 1, defects: 2, criticalFound: 1, critical: 1, validExtras: 1, falsePositives: 2, nits: 1, judgeErrors: 0 });
  });
  it("counts a missing judge result as an error, not as found or missed", () => {
    const s = summarizeReview([], [task]);
    expect(s).toMatchObject({ defectsFound: 0, defects: 2, judgeErrors: 1 });
  });
});

describe("agreement", () => {
  it("is perfect when judge and human always agree", () => {
    const a = agreement([{ judge: true, human: true }, { judge: false, human: false }]);
    expect(a).toEqual({ n: 2, agree: 2, rate: 1, kappa: 1 });
  });
  it("computes Cohen's kappa", () => {
    // 10 items: both yes 4, both no 4, judge yes/human no 1, judge no/human yes 1.
    const pairs = [
      ...Array(4).fill({ judge: true, human: true }),
      ...Array(4).fill({ judge: false, human: false }),
      { judge: true, human: false },
      { judge: false, human: true },
    ];
    const a = agreement(pairs);
    expect(a.rate).toBe(0.8);
    expect(a.kappa).toBeCloseTo(0.6, 10);
  });
  it("handles no data", () => expect(agreement([]).n).toBe(0));
});

describe("cost and formatting", () => {
  it("prices tokens per million", () => {
    expect(costUsd(findModel("claude-opus-5-6"), 1_000_000, 1_000_000)).toBe(24);
    expect(costUsd(findModel("claude-haiku-5-5"), 2000, 4000)).toBeCloseTo(0.0022, 10);
  });
  it("rejects unknown models", () => expect(() => findModel("gpt-x")).toThrow());
  it("formats percentages", () => {
    expect(pct(1, 3)).toBe("33%");
    expect(pct(0, 0)).toBe("n/a");
  });
});
