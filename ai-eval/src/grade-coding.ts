import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { CodingTask } from "./tasks.ts";

export type CodingOutcome = "pass" | "fail" | "no-code" | "load-error";

export interface CodingGrade {
  taskId: string;
  outcome: CodingOutcome;
  passed: number;
  total: number;
  failures: string[];
}

interface VitestJson {
  testResults: Array<{
    name: string;
    status: string;
    message?: string;
    assertionResults: Array<{ fullName: string; status: string; failureMessages: string[] }>;
  }>;
}

export function testCount(task: CodingTask): number {
  // Every `it(` in the hidden test file is one test; a module that fails to load fails all of them.
  return (readFileSync(join(task.dir, "hidden.test.ts"), "utf8").match(/^\s*it\(/gm) ?? []).length;
}

/**
 * Runs each task's hidden tests against a solution. `solutions` maps task id to source code
 * (null when the model gave no code). Model code runs in a child process with a time limit;
 * run untrusted output only in a disposable environment such as CI or a container.
 */
export function gradeCoding(tasks: CodingTask[], solutions: Map<string, string | null>, workDir: string): CodingGrade[] {
  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(workDir, { recursive: true });
  const grades = new Map<string, CodingGrade>();
  const toRun: CodingTask[] = [];
  for (const task of tasks) {
    const code = solutions.get(task.id);
    if (!code) {
      grades.set(task.id, { taskId: task.id, outcome: "no-code", passed: 0, total: testCount(task), failures: ["No code block in the reply"] });
      continue;
    }
    const dir = join(workDir, task.id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "solution.ts"), code);
    copyFileSync(join(task.dir, "hidden.test.ts"), join(dir, "hidden.test.ts"));
    toRun.push(task);
  }
  if (toRun.length) {
    const out = join(workDir, "vitest.json");
    const vitest = resolve(import.meta.dirname, "../node_modules/vitest/vitest.mjs");
    try {
      execFileSync(process.execPath, [vitest, "run", "--root", workDir, "--reporter=json", `--outputFile=${out}`, "--testTimeout=5000"], {
        stdio: "pipe",
        timeout: 180_000,
        // A zone behind UTC with no daylight saving, so code that uses local time instead of
        // UTC lands on the wrong calendar day and fails, whatever machine runs the grader.
        env: { ...process.env, TZ: "Pacific/Honolulu" },
      });
    } catch {
      // vitest exits non-zero when any test fails; the JSON report still has the details.
    }
    const report: VitestJson = JSON.parse(readFileSync(out, "utf8"));
    for (const task of toRun) {
      const file = report.testResults.find((r) => r.name.includes(`/${task.id}/hidden.test.ts`));
      const total = testCount(task);
      if (!file || file.assertionResults.length === 0) {
        grades.set(task.id, {
          taskId: task.id,
          outcome: "load-error",
          passed: 0,
          total,
          failures: [firstLine(file?.message ?? "The test file did not run")],
        });
        continue;
      }
      const passed = file.assertionResults.filter((a) => a.status === "passed").length;
      const failures = file.assertionResults
        .filter((a) => a.status !== "passed")
        .map((a) => `${a.fullName}: ${firstLine(a.failureMessages[0] ?? a.status)}`);
      grades.set(task.id, { taskId: task.id, outcome: passed === total ? "pass" : "fail", passed, total, failures });
    }
  }
  return tasks.map((t) => grades.get(t.id)!);
}

function firstLine(s: string): string {
  return s.split("\n")[0]!.slice(0, 300);
}
