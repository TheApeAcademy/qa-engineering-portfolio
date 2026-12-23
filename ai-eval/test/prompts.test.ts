import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { judgePrompt } from "../src/judge.ts";
import { codingPrompt, reviewPrompt } from "../src/prompts.ts";
import { loadCodingTasks, loadReviewTasks } from "../src/tasks.ts";

const root = join(import.meta.dirname, "..", "tasks");

describe("prompts", () => {
  it("never leak hidden tests or reference solutions into coding prompts", () => {
    for (const t of loadCodingTasks(root)) {
      const p = codingPrompt(t);
      expect(p).toContain(t.export);
      expect(p).not.toMatch(/describe\(|expect\(|reference/);
    }
  });
  it("never leak the answer key into review prompts", () => {
    for (const t of loadReviewTasks(root)) {
      const p = reviewPrompt(t);
      for (const d of t.defects) {
        expect(p).not.toContain(d.id);
        expect(p).not.toContain(d.summary);
      }
    }
  });
  it("gives the judge every answer-key id", () => {
    for (const t of loadReviewTasks(root)) {
      const p = judgePrompt(t, "review text");
      for (const d of t.defects) expect(p).toContain(d.id);
    }
  });
});
