// Prices in US dollars per million tokens (Anthropic API list prices, checked 2026-12-23).
export interface ModelSpec {
  id: string;
  label: string;
  inputPerMTok: number;
  outputPerMTok: number;
}

export const MODELS: ModelSpec[] = [
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", inputPerMTok: 0.1, outputPerMTok: 0.5 },
  { id: "claude-sonnet-5-6", label: "Claude Sonnet 5.6", inputPerMTok: 2, outputPerMTok: 10 },
  { id: "claude-opus-5-6", label: "Claude Opus 5.6", inputPerMTok: 4, outputPerMTok: 20 },
];

export const JUDGE_MODEL = "claude-opus-5-6";

export function findModel(id: string): ModelSpec {
  const m = MODELS.find((x) => x.id === id);
  if (!m) throw new Error(`Unknown model ${id}. Known: ${MODELS.map((x) => x.id).join(", ")}`);
  return m;
}

export function costUsd(model: ModelSpec, inputTokens: number, outputTokens: number): number {
  return (inputTokens * model.inputPerMTok + outputTokens * model.outputPerMTok) / 1_000_000;
}
