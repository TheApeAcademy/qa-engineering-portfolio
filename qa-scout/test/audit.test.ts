import { parse } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { RULE_IDS, audit, looksClientRendered, type PageFacts } from "../src/audit.js";

function facts(html: string, headers: Record<string, string> = {}, extra: Partial<PageFacts> = {}): PageFacts {
  return {
    url: "https://site.test/", finalUrl: "https://site.test/", status: 200, headers: new Headers(headers), setCookies: [],
    html, root: parse(html), bytes: html.length, ms: 200, httpVersionLandsOn: "https://site.test/", ...extra,
  };
}
const result = (f: PageFacts, id: string) => audit(f).find((x) => x.id === id)!;

const SECURE = {
  "strict-transport-security": "max-age=63072000; includeSubDomains", "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "content-encoding": "br",
};
const CLEAN = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Clean page for the audit tests</title><meta name="description" content="A description long enough to pass the fifty character minimum easily.">
<link rel="canonical" href="https://site.test/"><link rel="icon" href="/f.svg">
<meta property="og:title" content="t"><meta property="og:description" content="d"><meta property="og:image" content="/i.png"></head>
<body><h1>Hi</h1><h2>Sub</h2><img src="a.png" alt="A"><a href="/x">Go</a><button aria-label="Close"></button>
<label for="e">Email</label><input id="e"><label>Name <input></label><input type="hidden" name="t"></body></html>`;

describe("audit", () => {
  it("has 30 rules with unique ids", () => {
    expect(RULE_IDS).toHaveLength(30);
    expect(new Set(RULE_IDS).size).toBe(30);
  });

  it("passes every rule on a clean page (no false positives)", () => {
    const failed = audit(facts(CLEAN, SECURE)).filter((f) => !f.passed);
    expect(failed.map((f) => `${f.id}: ${f.actual}`)).toEqual([]);
  });

  it("flags plain HTTP and skips HTTPS-only rules", () => {
    const f = facts(CLEAN, {}, { finalUrl: "http://site.test/", httpVersionLandsOn: null });
    expect(result(f, "SEC-HTTPS").passed).toBe(false);
    expect(result(f, "SEC-HSTS").passed).toBe(true);
    expect(result(f, "SEC-MIXED-CONTENT").passed).toBe(true);
  });

  it("flags http:// that does not redirect to https", () => {
    expect(result(facts(CLEAN, SECURE, { httpVersionLandsOn: "http://site.test/" }), "SEC-HTTP-REDIRECT").passed).toBe(false);
  });

  it("grades HSTS max-age", () => {
    const f = result(facts(CLEAN, { ...SECURE, "strict-transport-security": "max-age=300" }), "SEC-HSTS");
    expect(f).toMatchObject({ passed: false, severity: "low" });
  });

  it("flags missing CSP and a CSP that allows inline scripts", () => {
    const { "content-security-policy": _, ...noCsp } = SECURE;
    expect(result(facts(CLEAN, { ...noCsp, "x-frame-options": "DENY" }), "SEC-CSP").passed).toBe(false);
    expect(result(facts(CLEAN, { ...SECURE, "content-security-policy": "script-src 'self' 'unsafe-inline'" }), "SEC-CSP").passed).toBe(false);
    expect(result(facts(CLEAN, { ...SECURE, "content-security-policy": "script-src 'self' 'unsafe-inline' 'nonce-abc'" }), "SEC-CSP").passed).toBe(true);
  });

  it("accepts X-Frame-Options or frame-ancestors for clickjacking", () => {
    expect(result(facts(CLEAN, { "x-frame-options": "SAMEORIGIN" }), "SEC-FRAME").passed).toBe(true);
    expect(result(facts(CLEAN, { "x-frame-options": "ALLOW-FROM x" }), "SEC-FRAME").passed).toBe(false);
  });

  it("flags version leaks but not a bare server name", () => {
    expect(result(facts(CLEAN, { server: "Vercel" }), "SEC-VERSION-LEAK").passed).toBe(true);
    expect(result(facts(CLEAN, { server: "nginx/1.18.0" }), "SEC-VERSION-LEAK").passed).toBe(false);
    expect(result(facts(CLEAN, { "x-powered-by": "Next.js" }), "SEC-VERSION-LEAK").passed).toBe(false);
  });

  it("lists cookies missing flags", () => {
    const f = result(facts(CLEAN, SECURE, { setCookies: ["sid=1; Path=/; HttpOnly", "ok=1; Secure; HttpOnly; SameSite=Strict"] }), "SEC-COOKIES");
    expect(f.passed).toBe(false);
    expect(f.evidence).toEqual(["sid: missing Secure, SameSite"]);
  });

  it("rates mixed scripts high and mixed images medium", () => {
    expect(result(facts(`<script src="http://x.test/a.js"></script>`, SECURE), "SEC-MIXED-CONTENT")).toMatchObject({ passed: false, severity: "high" });
    expect(result(facts(`<img src="http://x.test/a.png" alt="">`, SECURE), "SEC-MIXED-CONTENT")).toMatchObject({ passed: false, severity: "medium" });
  });

  it("flags forms posting over http", () => {
    expect(result(facts(`<form action="http://x.test/login"></form>`), "SEC-FORM-HTTP").passed).toBe(false);
    expect(result(facts(`<form action="/login"></form>`), "SEC-FORM-HTTP").passed).toBe(true);
  });

  it("checks image alt text, allowing decorative alt=\"\"", () => {
    const f = result(facts(`<img src="a"><img src="b" alt=""><img src="c" aria-hidden="true">`), "A11Y-IMG-ALT");
    expect(f.passed).toBe(false);
    expect(f.actual).toBe("1 of 3 images have no alt attribute");
  });

  it("does not treat a placeholder as a label", () => {
    expect(result(facts(`<input placeholder="Email">`), "A11Y-FORM-LABELS").passed).toBe(false);
    expect(result(facts(`<input aria-label="Email"><input type="submit">`), "A11Y-FORM-LABELS").passed).toBe(true);
  });

  it("finds icon-only controls with no name", () => {
    expect(result(facts(`<a href="/"><svg></svg></a>`), "A11Y-CONTROL-NAMES").passed).toBe(false);
    expect(result(facts(`<a href="/"><img src="l.png" alt="Home"></a><button title="Menu"></button>`), "A11Y-CONTROL-NAMES").passed).toBe(true);
    expect(result(facts(`<span id="l">Open</span><button aria-labelledby="l"></button>`), "A11Y-CONTROL-NAMES").passed).toBe(true);
  });

  it("flags zoom blocking", () => {
    expect(result(facts(`<meta name="viewport" content="width=device-width, maximum-scale=1">`), "A11Y-ZOOM").passed).toBe(false);
    expect(result(facts(`<meta name="viewport" content="width=device-width, user-scalable=0">`), "A11Y-ZOOM").passed).toBe(false);
  });

  it("finds duplicate ids and skipped headings", () => {
    expect(result(facts(`<i id="a"></i><i id="a"></i><i id="b"></i>`), "A11Y-DUPLICATE-IDS").evidence).toEqual(['id="a" used 2 times']);
    expect(result(facts(`<h1>a</h1><h3>b</h3>`), "A11Y-HEADING-ORDER").passed).toBe(false);
    expect(result(facts(`<h1>a</h1><h2>b</h2><h2>c</h2><h1>d</h1>`), "A11Y-HEADING-ORDER").passed).toBe(true);
  });

  it("checks title length and h1 count", () => {
    expect(result(facts(`<title>Hi</title>`), "SEO-TITLE")).toMatchObject({ passed: false, severity: "low" });
    expect(result(facts(``), "SEO-TITLE")).toMatchObject({ passed: false, severity: "medium" });
    expect(result(facts(`<h1>a</h1><h1>b</h1>`), "SEO-H1").passed).toBe(false);
  });

  it("flags noindex from a meta tag or header", () => {
    expect(result(facts(`<meta name="robots" content="noindex">`), "SEO-NOINDEX").passed).toBe(false);
    expect(result(facts(``, { "x-robots-tag": "noindex" }), "SEO-NOINDEX").passed).toBe(false);
  });

  it("grades slow responses and blocking scripts", () => {
    expect(result(facts(CLEAN, SECURE, { ms: 5000 }), "PERF-RESPONSE-TIME")).toMatchObject({ passed: false, severity: "medium" });
    expect(result(facts(`<head><script src="a.js"></script><script src="b.js" defer></script><script type="module" src="c.js"></script><script src="legacy.js" nomodule></script></head>`), "PERF-BLOCKING-SCRIPTS").evidence).toHaveLength(1);
  });

  it("caps evidence at 8 items", () => {
    const imgs = Array.from({ length: 20 }, (_, i) => `<img src="${i}.png">`).join("");
    expect(result(facts(imgs), "A11Y-IMG-ALT").evidence).toHaveLength(8);
  });

  it("spots pages that render in the browser", () => {
    expect(looksClientRendered(parse(`<body><div id="root"></div><script src="/a.js"></script></body>`))).toBe(true);
    expect(looksClientRendered(parse(CLEAN))).toBe(false);
  });
});
