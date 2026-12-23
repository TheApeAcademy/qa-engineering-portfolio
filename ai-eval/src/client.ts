import Anthropic from "@anthropic-ai/sdk";

export interface ModelReply {
  model: string;
  taskId: string;
  text: string;
  stopReason: string | null;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  error?: string;
}

let client: Anthropic | undefined;
export function getClient(): Anthropic {
  // Reads ANTHROPIC_API_KEY (or an `ant auth login` profile) from the environment.
  client ??= new Anthropic();
  return client;
}

/**
 * One request per task, same settings for every model. No server-side refusal fallback:
 * a fallback would let a different model answer, which would corrupt the comparison, so a
 * refusal is recorded as its own outcome instead.
 */
export async function ask(model: string, taskId: string, system: string, prompt: string): Promise<ModelReply> {
  const started = Date.now();
  try {
    const res = await getClient().messages.create({
      model,
      max_tokens: 16000,
      system,
      messages: [{ role: "user", content: prompt }],
      output_config: { effort: "medium" },
    });
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
    return {
      model,
      taskId,
      text,
      stopReason: res.stop_reason,
      inputTokens: res.usage.input_tokens,
      outputTokens: res.usage.output_tokens,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    const message =
      err instanceof Anthropic.RateLimitError ? `rate limited: ${err.message}`
      : err instanceof Anthropic.APIError ? `API error ${err.status}: ${err.message}`
      : String(err);
    return { model, taskId, text: "", stopReason: null, inputTokens: 0, outputTokens: 0, latencyMs: Date.now() - started, error: message };
  }
}
