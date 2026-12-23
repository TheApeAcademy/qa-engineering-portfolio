/** Small fixed-window limiter. Per server instance, so it slows abuse rather than stopping it. */
export class RateLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>();
  constructor(private readonly limit: number, private readonly windowMs: number) {}

  take(key: string, now = Date.now()): { ok: boolean; retryAfterS: number } {
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
      return { ok: true, retryAfterS: 0 };
    }
    entry.count++;
    return entry.count <= this.limit ? { ok: true, retryAfterS: 0 } : { ok: false, retryAfterS: Math.ceil((entry.resetAt - now) / 1000) };
  }
}
