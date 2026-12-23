import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gradeCoding } from "../src/grade-coding.ts";
import { loadCodingTasks } from "../src/tasks.ts";

// Mutation testing of the hidden tests: plausible wrong solutions, the kind a model writes,
// must each be caught by at least one hidden test.
const root = join(import.meta.dirname, "..");
const tasks = loadCodingTasks(join(root, "tasks"));
const ref = (id: string) => readFileSync(join(root, "tasks", "coding", id, "reference.ts"), "utf8");

const mutants: Array<{ task: string; why: string; code: string }> = [
  { task: "09-paginate", why: "off-by-one page offset", code: ref("09-paginate").replace("(page - 1) * pageSize", "page * pageSize") },
  { task: "09-paginate", why: "hasNext true on the last page", code: ref("09-paginate").replace("page < totalPages", "page <= totalPages") },
  { task: "02-format-naira", why: "float division loses precision", code: `export function formatNaira(k: number): string { if (!Number.isSafeInteger(k)) throw new RangeError("x"); const s = (Math.abs(k) / 100).toFixed(2).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","); return (k < 0 ? "-" : "") + "₦" + s; }` },
  { task: "10-round-half-even", why: "Number + toFixed instead of decimal strings", code: `export function roundHalfEven(v: string, d: number): string { if (!/^-?\\d+(\\.\\d+)?$/.test(v)) throw new Error("x"); if (!Number.isInteger(d) || d < 0 || d > 10) throw new RangeError("x"); return Number(v).toFixed(d); }` },
  { task: "11-add-business-days", why: "local time instead of UTC", code: ref("11-add-business-days").replaceAll("getUTCDay", "getDay") },
  { task: "12-roman-to-int", why: "converts without validating", code: `const V: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }; export function romanToInt(s: string): number { if (!/^[IVXLCDM]+$/.test(s)) throw new Error("x"); let t = 0; for (let i = 0; i < s.length; i++) { const c = V[s[i]!]!, n = V[s[i + 1] ?? ""] ?? 0; t += c < n ? -c : c; } return t; }` },
  { task: "04-merge-intervals", why: "touching intervals not merged", code: ref("04-merge-intervals").replace("s <= last[1]", "s < last[1]") },
  { task: "05-compare-semver", why: "pre-release compared as plain strings", code: ref("05-compare-semver").replace("if (pn && qn) return BigInt(p) < BigInt(q) ? -1 : 1;", "") },
];

describe("hidden tests catch plausible wrong solutions", () => {
  for (const [i, m] of mutants.entries()) {
    it(`${m.task}: ${m.why}`, () => {
      const task = tasks.find((t) => t.id === m.task)!;
      const code = m.code;
      expect(code).not.toBe(ref(m.task)); // the mutation really changed something
      const [grade] = gradeCoding([task], new Map([[task.id, code]]), join(root, ".work", `mutant-${i}`));
      expect(grade!.outcome).not.toBe("pass");
    }, 120_000);
  }
});

describe("grader outcomes", () => {
  const task = tasks.find((t) => t.id === "07-luhn")!;
  it("passes the reference", () => {
    const [g] = gradeCoding([task], new Map([[task.id, ref(task.id)]]), join(root, ".work", "grader-ref"));
    expect(g).toMatchObject({ outcome: "pass", passed: g!.total });
  }, 120_000);
  it("reports a missing reply as no-code", () => {
    const [g] = gradeCoding([task], new Map([[task.id, null]]), join(root, ".work", "grader-none"));
    expect(g!.outcome).toBe("no-code");
  });
  it("reports code that does not load as load-error", () => {
    const [g] = gradeCoding([task], new Map([[task.id, "export function isValidCardNumber(: {\n"]]), join(root, ".work", "grader-syntax"));
    expect(g).toMatchObject({ outcome: "load-error", passed: 0 });
  }, 120_000);
});
