import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleScan } from "../src/handler.js";
import { bugReports, toMarkdown } from "../src/report.js";
import { BlockedAddressError, defaultPolicy, safeFetch, type FetchPolicy } from "../src/safe-fetch.js";
import { PageFetchError, scan, type ScanResult } from "../src/scan.js";
import { startFixtureSite } from "./fixture-site.js";

// The fixture site runs on 127.0.0.1. Tests allow that address but keep 127.0.0.2 blocked,
// standing in for "an internal address", so the guard is exercised end to end.
const policy: FetchPolicy = { ...defaultPolicy, isBlocked: (ip) => ip === "127.0.0.2" };
let base = "";
let server: Server;

beforeAll(async () => ({ base, server } = await startFixtureSite()));
afterAll(() => server.close());

describe("safeFetch", () => {
  it("follows redirects and records them", async () => {
    const r = await safeFetch(`${base}/moved`, { timeoutMs: 3000 }, policy);
    expect(r.status).toBe(200);
    expect(r.redirects).toEqual([`${base}/ok`]);
  });
  it("refuses a redirect into a blocked address", async () => {
    await expect(safeFetch(`${base}/to-internal`, { timeoutMs: 3000 }, policy)).rejects.toThrow(BlockedAddressError);
  });
  it("stops redirect loops", async () => {
    await expect(safeFetch(`${base}/loop`, { timeoutMs: 3000 }, policy)).rejects.toThrow(/Too many redirects/);
  });
  it("blocks localhost with the production policy", async () => {
    await expect(safeFetch(`${base}/ok`, { timeoutMs: 3000 })).rejects.toThrow(BlockedAddressError);
  });
});

describe("scan of a clean page", () => {
  let r: ScanResult;
  beforeAll(async () => { r = await scan(`${base}/good`, { policy }); });

  it("finds no broken links and notes the redirect", () => {
    expect(r.summary.links.broken).toBe(0);
    expect(r.links.find((l) => l.url === `${base}/moved`)).toMatchObject({ status: "redirected", finalUrl: `${base}/ok` });
  });
  it("reports only the HTTPS-related failures a plain-HTTP test server must have", () => {
    expect(r.findings.filter((f) => !f.passed).map((f) => f.id)).toEqual(["SEC-HTTPS"]);
  });
});

describe("scan of a page with planted defects", () => {
  let r: ScanResult;
  beforeAll(async () => { r = await scan(`${base}/bad`, { policy }); });
  const link = (path: string) => r.links.find((l) => l.url.endsWith(path))!;

  it("classifies every planted link correctly", () => {
    expect(link("/gone")).toMatchObject({ status: "broken", httpStatus: 404, count: 2 });
    expect(link("/server-error")).toMatchObject({ status: "broken", httpStatus: 500 });
    expect(link("/forbidden")).toMatchObject({ status: "unverified", httpStatus: 403 });
    expect(link("/missing.png")).toMatchObject({ status: "broken", kind: "image" });
    expect(r.links.find((l) => l.url.includes("127.0.0.2"))).toMatchObject({ status: "blocked" });
    expect(link("cdn.example.invalid/lib.js")).toMatchObject({ status: "broken", kind: "script" });
    expect(link("/ok")).toMatchObject({ status: "ok" });
  });
  it("treats markup inside <title> as text, as browsers do", () => {
    expect(r.links.some((l) => l.url.endsWith("/x"))).toBe(false);
  });
  it("ignores mailto, javascript and fragment links", () => {
    expect(r.links.some((l) => /mailto|javascript|#/.test(l.url))).toBe(false);
  });
  it("catches the planted page defects", () => {
    const failed = new Set(r.findings.filter((f) => !f.passed).map((f) => f.id));
    for (const id of ["A11Y-LANG", "A11Y-IMG-ALT", "A11Y-FORM-LABELS", "A11Y-CONTROL-NAMES", "A11Y-ZOOM", "A11Y-DUPLICATE-IDS", "A11Y-HEADING-ORDER",
      "SEO-H1", "SEO-DESCRIPTION", "SEO-CANONICAL", "SEC-VERSION-LEAK", "SEC-COOKIES", "SEC-FORM-HTTP", "SEC-CSP", "PERF-BLOCKING-SCRIPTS"]) {
      expect(failed, id).toContain(id);
    }
  });
  it("turns findings into bug reports, most severe first", () => {
    const bugs = bugReports(r);
    expect(bugs[0]!.severity).toBe("high");
    expect(bugs.find((b) => b.title.includes("broken link"))!.evidence.join()).toContain("/gone");
    const md = toMarkdown(r);
    expect(md).toContain("**Steps to reproduce**");
    expect(md).toMatch(/## Bug 1: /);
    expect(bugs.map((b) => b.title)).toContain("[Security] No effective Content-Security-Policy");
    expect(md).toContain("`X-Frame-Options: DENY`");
    expect(md).not.toContain("\\`");
    const nosniff = bugs.find((b) => b.title.includes("nosniff"));
    expect(nosniff?.steps[1] ?? "").toMatch(/response headers/);
  });
  it("scores a defect-heavy page low", () => expect(r.score).toBeLessThan(40));
});

describe("scan limits", () => {
  it("stops checking links when the time budget runs out", async () => {
    const r = await scan(`${base}/bad`, { policy, budgetMs: 1, maxLinks: 120 });
    expect(r.links.every((l) => l.status === "not-checked")).toBe(true);
  });
  it("caps the number of links checked", async () => {
    const r = await scan(`${base}/bad`, { policy, maxLinks: 2 });
    expect(r.links.filter((l) => l.status === "not-checked").length).toBe(r.links.length - 2);
  });
  it("refuses non-HTML responses and error pages", async () => {
    await expect(scan(`${base}/pdf`, { policy })).rejects.toThrow(PageFetchError);
    await expect(scan(`${base}/nothing-here`, { policy })).rejects.toThrow(/HTTP 404/);
  });
});

describe("API handler", () => {
  const call = (q: string, ip = "1.1.1.1") => handleScan(new Request(`https://qa.test/api/scan${q}`, { headers: { "x-real-ip": ip } }), policy);
  it("requires a url", async () => expect((await call("")).status).toBe(400));
  it("rejects private targets with a clear message", async () => {
    const res = await handleScan(new Request("https://qa.test/api/scan?url=http://169.254.169.254/", { headers: { "x-real-ip": "2.2.2.2" } }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/private/);
  });
  it("returns JSON with bug reports and markdown", async () => {
    const res = await call(`?url=${encodeURIComponent(`${base}/bad`)}`, "3.3.3.3");
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.bugReports.length).toBeGreaterThan(5);
    expect(body.markdown).toContain("QA Scout report");
  });
  it("returns plain markdown on request", async () => {
    const res = await call(`?url=${encodeURIComponent(`${base}/good`)}&format=markdown`, "4.4.4.4");
    expect(res.headers.get("content-type")).toMatch(/markdown/);
  });
  it("rate-limits one address to 8 scans a minute", async () => {
    const statuses = [];
    for (let i = 0; i < 9; i++) statuses.push((await call("?url=ftp://x", "5.5.5.5")).status);
    expect(statuses.slice(0, 8).every((s) => s === 400)).toBe(true);
    expect(statuses[8]).toBe(429);
  });
});
