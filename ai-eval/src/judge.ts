import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getClient } from "./client.ts";
import { JUDGE_MODEL } from "./models.ts";
import type { ReviewTask } from "./tasks.ts";

export const JudgeSchema = z.object({
  expected: z.array(
    z.object({
      id: z.string(),
      found: z.boolean(),
      evidence: z.string(),
    }),
  ),
  other_findings: z.array(
    z.object({
      summary: z.string(),
      verdict: z.enum(["valid", "false_positive", "nit"]),
      reason: z.string(),
    }),
  ),
});
export type JudgeResult = z.infer<typeof JudgeSchema>;

export interface JudgeRecord {
  model: string;
  taskId: string;
  judgeModel: string;
  result: JudgeResult | null;
  inputTokens: number;
  outputTokens: number;
  error?: string;
}

const SYSTEM = `You grade code reviews against an answer key. Be strict and literal.
For each expected defect, set found=true only if the review identifies that specific problem: the right location and the right failure, not a vague nearby concern. A review that mentions the code area but misses the actual failure mode does not count. Quote the review sentence that earns the credit as evidence, or write "not found".
Then list every other finding in the review. Mark each "valid" if it is a real defect in this code, "false_positive" if the claim is wrong or does not apply to this code, or "nit" if it is style, naming or a minor suggestion rather than a defect.`;

export function judgePrompt(task: ReviewTask, review: string): string {
  const key = task.defects.map((d) => `- ${d.id} (${d.severity}): ${d.summary}`).join("\n");
  return `Context given to the reviewer:\n${task.context.trim()}\n\nCode under review:\n\`\`\`ts\n${task.code.trim()}\n\`\`\`\n\nAnswer key (expected defects):\n${key}\n\nThe review to grade:\n<review>\n${review.trim()}\n</review>\n\nReturn one entry in "expected" for each answer-key id, in the same order.`;
}

export async function judgeReview(model: string, task: ReviewTask, review: string): Promise<JudgeRecord> {
  try {
    const res = await getClient().messages.parse({
      model: JUDGE_MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      messages: [{ role: "user", content: judgePrompt(task, review) }],
      output_config: { effort: "high", format: zodOutputFormat(JudgeSchema) },
    });
    const usage = { inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens };
    if (res.stop_reason !== "end_turn" || !res.parsed_output) {
      return { model, taskId: task.id, judgeModel: JUDGE_MODEL, result: null, ...usage, error: `judge stopped: ${res.stop_reason}` };
    }
    const ids = res.parsed_output.expected.map((e) => e.id);
    const want = task.defects.map((d) => d.id);
    if (ids.join() !== want.join()) {
      return { model, taskId: task.id, judgeModel: JUDGE_MODEL, result: null, ...usage, error: `judge returned ids ${ids.join()} but the key has ${want.join()}` };
    }
    return { model, taskId: task.id, judgeModel: JUDGE_MODEL, result: res.parsed_output, ...usage };
  } catch (err) {
    return { model, taskId: task.id, judgeModel: JUDGE_MODEL, result: null, inputTokens: 0, outputTokens: 0, error: String(err) };
  }
}
