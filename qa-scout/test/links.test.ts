import { parse } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { classify, extractLinks } from "../src/links.js";

describe("extractLinks", () => {
  const html = `<base href="/docs/"><a href="intro">Intro</a><a href="intro#part">Again</a><a href="mailto:x@y.z">m</a>
<a href="javascript:void(0)">j</a><a href="#top">t</a><a href="tel:123">t</a><img src="/i.png" alt="pic">
<script src="https://cdn.test/a.js"></script><link rel="stylesheet" href="s.css"><link rel="preconnect" href="https://x.test">
<link rel="icon" href="/f.ico"><iframe src="//video.test/e/1"></iframe><a href="http://[bad">bad</a><a href="ftp://x.test/f">ftp</a>`;
  const links = extractLinks(parse(html), "https://site.test/page");

  it("resolves against <base>, drops fragments and dedupes", () => {
    const intro = links.find((l) => l.url === "https://site.test/docs/intro")!;
    expect(intro).toMatchObject({ kind: "link", count: 2, text: "Intro" });
  });
  it("skips mailto, tel, javascript, fragments, preconnect, invalid and non-web URLs", () => {
    expect(links.map((l) => l.url).sort()).toEqual([
      "https://cdn.test/a.js", "https://site.test/docs/intro", "https://site.test/docs/s.css", "https://site.test/f.ico", "https://site.test/i.png", "https://video.test/e/1",
    ]);
  });
  it("labels each resource type", () => {
    const kinds = Object.fromEntries(links.map((l) => [l.url, l.kind]));
    expect(kinds).toMatchObject({ "https://cdn.test/a.js": "script", "https://site.test/docs/s.css": "stylesheet", "https://site.test/f.ico": "icon", "https://video.test/e/1": "iframe", "https://site.test/i.png": "image" });
  });
});

describe("classify", () => {
  it.each([
    [200, 0, "ok"], [204, 0, "ok"], [200, 2, "redirected"], [404, 0, "broken"], [410, 0, "broken"], [500, 0, "broken"], [503, 1, "broken"],
    [400, 0, "broken"], [401, 0, "unverified"], [403, 0, "unverified"], [429, 0, "unverified"], [999, 0, "unverified"],
  ] as const)("HTTP %i after %i redirects is %s", (status, redirects, verdict) => expect(classify(status, redirects).status).toBe(verdict));
  it("explains redirects in the note", () => expect(classify(200, 1).note).toMatch(/1 redirect;/));
});
