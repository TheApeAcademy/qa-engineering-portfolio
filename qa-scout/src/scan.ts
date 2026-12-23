import { parse } from "node-html-parser";
import { audit, looksClientRendered, type Finding, type Severity } from "./audit.js";
import { checkLinks, extractLinks, type CheckedLink, type LinkStatus } from "./links.js";
import { checkTarget, defaultPolicy, readCapped, safeFetch, type FetchPolicy } from "./safe-fetch.js";

export interface ScanResult {
  url: string;
  finalUrl: string;
  status: number;
  scannedAt: string;
  durationMs: number;
  score: number;
  summary: {
    issues: Record<Severity, number>;
    rulesPassed: number;
    rulesTotal: number;
    links: Record<LinkStatus, number> & { total: number };
  };
  notes: string[];
  findings: Finding[];
  links: CheckedLink[];
}

export interface ScanOptions {
  policy?: FetchPolicy;
  maxLinks?: number;
  concurrency?: number;
  linkTimeoutMs?: number;
  /** Total time budget for the whole scan. */
  budgetMs?: number;
}

export class PageFetchError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = "PageFetchError";
  }
}

const WEIGHT: Record<Severity, number> = { high: 15, medium: 7, low: 3 };

/** 100 minus a weighted count of failed rules and broken links, floored at 0. */
export function computeScore(findings: Finding[], links: CheckedLink[]): number {
  const fromRules = findings.filter((f) => !f.passed).reduce((n, f) => n + WEIGHT[f.severity], 0);
  const broken = links.filter((l) => l.status === "broken");
  const fromLinks = Math.min(30, broken.reduce((n, l) => n + (l.kind === "link" ? 5 : 8), 0));
  return Math.max(0, 100 - fromRules - fromLinks);
}

export async function scan(rawUrl: string, opts: ScanOptions = {}): Promise<ScanResult> {
  const started = Date.now();
  const policy = opts.policy ?? defaultPolicy;
  const budget = opts.budgetMs ?? 40_000;
  const target = checkTarget(/^[a-z][a-z0-9+.-]*:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`, policy);

  const page = await safeFetch(target, { method: "GET", timeoutMs: 12_000, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5" }, policy);
  const type = page.headers.get("content-type") ?? "";
  if (page.status >= 400) {
    await page.response.body?.cancel();
    throw new PageFetchError(`The page answered HTTP ${page.status}, so there is nothing to scan`, page.status);
  }
  if (type && !/html/i.test(type)) {
    await page.response.body?.cancel();
    throw new PageFetchError(`That address returns ${type.split(";")[0]}, not a web page`);
  }
  const body = await readCapped(page.response, 3_000_000);
  const root = parse(body.text, { comment: false, blockTextElements: { script: true, noscript: true, style: true, pre: true, title: true, textarea: true } });

  const notes: string[] = [];
  if (body.truncated) notes.push("The HTML is over 3 MB, so only the first 3 MB were scanned.");
  if (page.redirects.length) notes.push(`The address redirected ${page.redirects.length} time${page.redirects.length > 1 ? "s" : ""}, ending at ${page.url}.`);
  if (looksClientRendered(root)) notes.push("This page builds most of its content with JavaScript in the browser. The scan covers the HTML the server sends, so links and elements added later by scripts are not included.");

  // Does http:// send visitors to https://? Only meaningful when the page is on HTTPS.
  let httpVersionLandsOn: string | null = null;
  if (page.url.startsWith("https://")) {
    const http = new URL(page.url);
    http.protocol = "http:";
    try {
      const r = await safeFetch(http, { method: "HEAD", timeoutMs: 6000 }, policy);
      await r.response.body?.cancel();
      httpVersionLandsOn = r.url;
    } catch {
      // Nothing answers on http://, so there is no insecure version to land on.
      httpVersionLandsOn = "https:// (nothing is served on http://)";
    }
  }

  const setCookies = (page.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  const findings = audit({
    url: target.href, finalUrl: page.url, status: page.status, headers: page.headers, setCookies,
    html: body.text, root, bytes: body.bytes, ms: page.ms, httpVersionLandsOn,
  });

  const found = extractLinks(root, page.url);
  const links = await checkLinks(found, policy, {
    maxLinks: opts.maxLinks ?? 120,
    concurrency: opts.concurrency ?? 10,
    timeoutMs: opts.linkTimeoutMs ?? 8000,
    deadline: started + budget,
  });

  const linkCounts = { ok: 0, redirected: 0, broken: 0, unverified: 0, blocked: 0, "not-checked": 0, total: links.length };
  for (const l of links) linkCounts[l.status]++;
  const issues = { high: 0, medium: 0, low: 0 };
  for (const f of findings) if (!f.passed) issues[f.severity]++;

  return {
    url: target.href,
    finalUrl: page.url,
    status: page.status,
    scannedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    score: computeScore(findings, links),
    summary: { issues, rulesPassed: findings.filter((f) => f.passed).length, rulesTotal: findings.length, links: linkCounts },
    notes,
    findings,
    links,
  };
}
