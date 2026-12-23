interface StoredToken { userId: string; expiresAt: number }
interface Deps {
  tokens: Map<string, StoredToken>;
  setPassword(userId: string, password: string): Promise<void>;
}

export function createResetToken(userId: string, deps: Deps, now = Date.now()): string {
  const token = Math.random().toString(36).slice(2, 10);
  deps.tokens.set(token, { userId, expiresAt: now + 60 * 60 * 1000 });
  return token;
}

export async function resetPassword(token: string, newPassword: string, deps: Deps, now = Date.now()): Promise<boolean> {
  const stored = deps.tokens.get(token);
  if (!stored || stored.expiresAt < now) return false;
  await deps.setPassword(stored.userId, newPassword);
  return true;
}
