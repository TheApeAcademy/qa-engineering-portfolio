import type { CodingTask, ReviewTask } from "./tasks.ts";

// The same instructions go to every model, so differences in the results come from the models.
export const CODING_SYSTEM =
  "You are a careful senior TypeScript engineer. Implement exactly the specification you are given, including every edge case and error rule it states.";

export function codingPrompt(task: CodingTask): string {
  return [
    task.prompt.trim(),
    "",
    `Reply with one TypeScript code block containing the complete module. It must export \`${task.export}\` as a named export, use no imports, and run under Node 22 with TypeScript type stripping (no enums, namespaces or parameter properties).`,
  ].join("\n");
}

export const REVIEW_SYSTEM =
  "You are a senior engineer doing a code review focused on correctness and security. Report real defects only; do not pad the review with style comments.";

export function reviewPrompt(task: ReviewTask): string {
  return [
    "Review this TypeScript code before it ships.",
    "",
    "Context:",
    task.context.trim(),
    "",
    "```ts",
    task.code.trim(),
    "```",
    "",
    "List each defect you find as a numbered item with: the line or function, what is wrong, a concrete input or situation that triggers it, and the fix. If you find nothing wrong, say so.",
  ].join("\n");
}
