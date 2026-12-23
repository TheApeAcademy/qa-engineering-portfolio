import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface CodingTask {
  kind: "coding";
  id: string;
  title: string;
  export: string;
  focus: string;
  dir: string;
  prompt: string;
}

export interface ExpectedDefect {
  id: string;
  summary: string;
  severity: "critical" | "high" | "medium" | "low";
}

export interface ReviewTask {
  kind: "review";
  id: string;
  title: string;
  focus: string;
  dir: string;
  code: string;
  context: string;
  defects: ExpectedDefect[];
}

export type Task = CodingTask | ReviewTask;

const read = (p: string) => readFileSync(p, "utf8");

export function loadCodingTasks(root: string): CodingTask[] {
  const base = join(root, "coding");
  return readdirSync(base).sort().map((name) => {
    const dir = join(base, name);
    const meta = JSON.parse(read(join(dir, "task.json")));
    for (const f of ["prompt.md", "hidden.test.ts", "reference.ts"]) {
      if (!existsSync(join(dir, f))) throw new Error(`${name} is missing ${f}`);
    }
    if (meta.id !== name) throw new Error(`${name}: task.json id is ${meta.id}`);
    return { kind: "coding", ...meta, dir, prompt: read(join(dir, "prompt.md")) };
  });
}

export function loadReviewTasks(root: string): ReviewTask[] {
  const base = join(root, "review");
  return readdirSync(base).sort().map((name) => {
    const dir = join(base, name);
    const meta = JSON.parse(read(join(dir, "task.json")));
    if (meta.id !== name) throw new Error(`${name}: task.json id is ${meta.id}`);
    if (!Array.isArray(meta.defects) || meta.defects.length === 0) throw new Error(`${name} lists no expected defects`);
    return { kind: "review", ...meta, dir, code: read(join(dir, "code.ts")), context: read(join(dir, "context.md")) };
  });
}
