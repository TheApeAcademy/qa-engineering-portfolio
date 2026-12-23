// Pulls the module a model wrote out of its reply: the last fenced code block that has an
// export in it, because models sometimes show a usage example after the full module.
export function extractCode(reply: string): string | null {
  const blocks = [...reply.matchAll(/```(?:ts|typescript|tsx|js|javascript)?[^\n]*\n([\s\S]*?)```/g)]
    .map((m) => m[1]!)
    .filter((b) => b.trim().length > 0);
  if (!blocks.length) return null;
  const withExport = blocks.filter((b) => /\bexport\b/.test(b));
  const pick = withExport.length ? withExport[withExport.length - 1]! : blocks[blocks.length - 1]!;
  return pick.trim() + "\n";
}
