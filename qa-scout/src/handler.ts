import { toMarkdown, bugReports } from "./report.js";
import { RateLimiter } from "./rate-limit.js";
import { BlockedAddressError, InvalidTargetError, defaultPolicy, type FetchPolicy } from "./safe-fetch.js";
import { PageFetchError, scan } from "./scan.js";

const limiter = new RateLimiter(8, 60_000);

const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*", ...extra },
  });

/** GET /api/scan?url=https://example.com[&format=json|markdown] */
export async function handleScan(request: Request, policy: FetchPolicy = defaultPolicy): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const url = params.get("url")?.trim();
  if (!url) return json(400, { error: "Add ?url= with the page to scan, for example /api/scan?url=https://example.com" });
  if (url.length > 2000) return json(400, { error: "That URL is too long" });

  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const rl = limiter.take(ip);
  if (!rl.ok) return json(429, { error: `Too many scans. Try again in ${rl.retryAfterS} seconds.` }, { "retry-after": String(rl.retryAfterS) });

  try {
    const result = await scan(url, { policy });
    if (params.get("format") === "markdown") {
      return new Response(toMarkdown(result), { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" } });
    }
    return json(200, { ...result, bugReports: bugReports(result), markdown: toMarkdown(result) });
  } catch (err) {
    if (err instanceof InvalidTargetError) return json(400, { error: err.message });
    if (err instanceof BlockedAddressError) return json(400, { error: "That address is private, local or reserved, so QA Scout will not request it." });
    if (err instanceof PageFetchError) return json(422, { error: err.message, status: err.status });
    const e = err as Error & { cause?: { code?: string } };
    const code = e.cause?.code;
    if (code === "ENOTFOUND" || code === "EAI_AGAIN") return json(422, { error: "That domain does not exist (DNS lookup failed). Check the spelling." });
    if (e.name === "TimeoutError" || e.name === "AbortError") return json(504, { error: "The site took too long to respond." });
    if (/certificate|SSL|TLS/i.test(`${code ?? ""} ${e.message} ${e.cause ?? ""}`)) return json(422, { error: "The site's HTTPS certificate is invalid, so the page could not be loaded securely." });
    console.error("scan failed", url, e);
    return json(502, { error: `Could not load the page (${code ?? e.message}).` });
  }
}
