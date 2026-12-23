import type { HTMLElement } from "node-html-parser";
import { BlockedAddressError, InvalidTargetError, safeFetch, type FetchPolicy } from "./safe-fetch.js";

export type LinkKind = "link" | "image" | "script" | "stylesheet" | "icon" | "iframe" | "media";

export interface FoundLink {
  url: string;
  kind: LinkKind;
  /** How the page wrote it, for the bug report. */
  raw: string;
  text: string;
  count: number;
}

export type LinkStatus = "ok" | "redirected" | "broken" | "unverified" | "blocked" | "not-checked";

export interface CheckedLink extends FoundLink {
  status: LinkStatus;
  httpStatus?: number;
  finalUrl?: string;
  redirects: number;
  note: string;
  ms?: number;
}

const SKIP = /^(mailto:|tel:|sms:|javascript:|data:|blob:|about:|#)/i;

export function extractLinks(root: HTMLElement, pageUrl: string): FoundLink[] {
  const base = root.querySelector("base[href]")?.getAttribute("href");
  let baseUrl = pageUrl;
  try {
    if (base) baseUrl = new URL(base, pageUrl).href;
  } catch { /* bad <base>, keep the page URL */ }

  const found = new Map<string, FoundLink>();
  const add = (raw: string | undefined, kind: LinkKind, text = "") => {
    if (!raw) return;
    const trimmed = raw.trim();
    if (!trimmed || SKIP.test(trimmed)) return;
    let url: URL;
    try {
      url = new URL(trimmed, baseUrl);
    } catch {
      return;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return;
    url.hash = "";
    const key = url.href;
    const existing = found.get(key);
    if (existing) existing.count++;
    else found.set(key, { url: key, kind, raw: trimmed, text: text.replace(/\s+/g, " ").trim().slice(0, 80), count: 1 });
  };

  for (const a of root.querySelectorAll("a[href], area[href]")) add(a.getAttribute("href"), "link", a.text || a.getAttribute("aria-label") || "");
  for (const img of root.querySelectorAll("img[src]")) add(img.getAttribute("src"), "image", img.getAttribute("alt") ?? "");
  for (const s of root.querySelectorAll("source[src], video[src], audio[src]")) add(s.getAttribute("src"), "media");
  for (const s of root.querySelectorAll("script[src]")) add(s.getAttribute("src"), "script");
  for (const f of root.querySelectorAll("iframe[src]")) add(f.getAttribute("src"), "iframe");
  for (const l of root.querySelectorAll("link[href]")) {
    const rel = (l.getAttribute("rel") ?? "").toLowerCase();
    if (rel.includes("stylesheet")) add(l.getAttribute("href"), "stylesheet");
    else if (rel.includes("icon")) add(l.getAttribute("href"), "icon");
  }
  return [...found.values()];
}

/** Turns one HTTP result into a verdict. Pure, so every rule is unit-tested. */
export function classify(httpStatus: number, redirects: number): { status: LinkStatus; note: string } {
  if (httpStatus >= 200 && httpStatus < 300) {
    return redirects ? { status: "redirected", note: `Works, but goes through ${redirects} redirect${redirects > 1 ? "s" : ""}; link to the final address instead` } : { status: "ok", note: "OK" };
  }
  if (httpStatus === 401 || httpStatus === 403 || httpStatus === 429 || httpStatus === 999) {
    return { status: "unverified", note: `The site answered ${httpStatus}. It may block automated checks, so check this one by hand` };
  }
  if (httpStatus === 404 || httpStatus === 410) return { status: "broken", note: `Page not found (${httpStatus})` };
  if (httpStatus >= 500) return { status: "broken", note: `Server error (${httpStatus})` };
  if (httpStatus >= 400) return { status: "broken", note: `Request failed (${httpStatus})` };
  return { status: "unverified", note: `Unexpected status ${httpStatus}` };
}

async function checkOne(link: FoundLink, policy: FetchPolicy, timeoutMs: number): Promise<CheckedLink> {
  try {
    let res = await safeFetch(link.url, { method: "HEAD", timeoutMs }, policy);
    await res.response.body?.cancel();
    // Many servers mishandle HEAD (405, 404 or 403 where GET works), so confirm failures with GET.
    if (res.status >= 400) {
      res = await safeFetch(link.url, { method: "GET", timeoutMs }, policy);
      await res.response.body?.cancel();
    }
    const v = classify(res.status, res.redirects.length);
    return { ...link, ...v, httpStatus: res.status, finalUrl: res.url, redirects: res.redirects.length, ms: res.ms };
  } catch (err) {
    if (err instanceof BlockedAddressError) return { ...link, status: "blocked", redirects: 0, note: "Points to a private or local address, so it was not requested" };
    if (err instanceof InvalidTargetError) return { ...link, status: "not-checked", redirects: 0, note: err.message };
    const e = err as Error & { cause?: { code?: string } };
    const code = e.cause?.code ?? "";
    if (e.name === "TimeoutError" || e.name === "AbortError") return { ...link, status: "unverified", redirects: 0, note: `No answer within ${timeoutMs / 1000} s` };
    if (code === "ENOTFOUND" || code === "EAI_AGAIN") return { ...link, status: "broken", redirects: 0, note: "The domain does not exist (DNS lookup failed)" };
    if (code === "ECONNREFUSED") return { ...link, status: "broken", redirects: 0, note: "Connection refused" };
    if (/certificate|SSL|TLS/i.test(`${code} ${e.cause ?? ""} ${e.message}`)) return { ...link, status: "broken", redirects: 0, note: "HTTPS certificate problem" };
    if (/redirects/.test(e.message)) return { ...link, status: "broken", redirects: 5, note: e.message };
    return { ...link, status: "unverified", redirects: 0, note: `Could not connect (${code || e.message})` };
  }
}

export async function checkLinks(
  links: FoundLink[],
  policy: FetchPolicy,
  opts: { maxLinks: number; concurrency: number; timeoutMs: number; deadline: number },
): Promise<CheckedLink[]> {
  const results: CheckedLink[] = links.map((l, i) =>
    i < opts.maxLinks
      ? { ...l, status: "not-checked", redirects: 0, note: "Not checked: the scan ran out of time" }
      : { ...l, status: "not-checked", redirects: 0, note: `Not checked: only the first ${opts.maxLinks} links are checked per scan` },
  );
  let next = 0;
  const worker = async () => {
    while (next < Math.min(links.length, opts.maxLinks)) {
      const i = next++;
      const left = opts.deadline - Date.now();
      if (left < 1000) return;
      results[i] = await checkOne(links[i]!, policy, Math.min(opts.timeoutMs, left));
    }
  };
  await Promise.all(Array.from({ length: opts.concurrency }, worker));
  return results;
}
