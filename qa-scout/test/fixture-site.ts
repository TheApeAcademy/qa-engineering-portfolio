import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * A small site with known defects, so every scan result can be checked against the truth.
 * /good is a clean page; /bad has planted problems; other paths serve links of each kind.
 */
export function fixtureHtml(base: string): Record<string, string> {
  return {
    "/good": `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>A clean test page for QA Scout</title>
<meta name="description" content="This page passes every check so the scanner can prove it does not invent problems.">
<link rel="canonical" href="${base}/good"><link rel="icon" href="/ok.svg">
<meta property="og:title" content="Good"><meta property="og:description" content="Good page"><meta property="og:image" content="${base}/ok.png">
</head><body><h1>Clean page</h1><h2>Section</h2><img src="/ok.png" alt="A chart">
<a href="/ok">Working link</a> <a href="/moved">Moved link</a>
<form action="/search"><label for="q">Search</label><input id="q" name="q"></form></body></html>`,
    "/bad": `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, user-scalable=no">
<script src="/app.js"></script></head><body>
<h1>One</h1><h1>Two</h1><h4>Skipped</h4>
<img src="/missing.png"><img src="/ok.png" alt="">
<a href="/ok">fine</a> <a href="/gone">Gone page</a> <a href="/gone#section">Same page again</a>
<a href="/server-error">Error page</a> <a href="/forbidden">Members only</a>
<a href="http://127.0.0.2:${new URL(base).port}/ok">Internal</a>
<a href="mailto:a@b.c">mail</a> <a href="javascript:void(0)">js</a> <a href="#top">top</a>
<a href="/icon"><svg width="10" height="10"></svg></a>
<input type="email" placeholder="Email"><div id="dup"></div><div id="dup"></div>
<script src="http://cdn.example.invalid/lib.js"></script>
<form action="http://example.invalid/login"><label>Pass <input type="password"></label></form>
<title><img src=x onerror=alert(1)></title>
</body></html>`,
  };
}

export async function startFixtureSite(): Promise<{ base: string; server: Server }> {
  let base = "";
  const server = createServer((req, res) => {
    const pages = fixtureHtml(base);
    const path = (req.url ?? "/").split("?")[0]!;
    const secure = { "content-security-policy": "default-src 'self'; frame-ancestors 'none'", "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "strict-transport-security": "max-age=31536000" };
    if (path === "/good") return void res.writeHead(200, { "content-type": "text/html; charset=utf-8", ...secure }).end(pages["/good"]);
    if (path === "/bad") return void res.writeHead(200, { "content-type": "text/html", "x-powered-by": "Express 4.17.1", "set-cookie": ["sid=abc; Path=/", "pref=1; Secure; HttpOnly; SameSite=Lax"] }).end(pages["/bad"]);
    if (path === "/ok" || path === "/ok.png" || path === "/ok.svg" || path === "/app.js" || path === "/search") return void res.writeHead(200, { "content-type": "text/plain" }).end("ok");
    if (path === "/moved") return void res.writeHead(301, { location: "/ok" }).end();
    if (path === "/loop") return void res.writeHead(302, { location: "/loop" }).end();
    if (path === "/to-internal") return void res.writeHead(302, { location: `http://127.0.0.2:${new URL(base).port}/ok` }).end();
    if (path === "/head-405") return void res.writeHead(req.method === "HEAD" ? 405 : 200).end("ok");
    if (path === "/server-error") return void res.writeHead(500).end("boom");
    if (path === "/forbidden") return void res.writeHead(403).end("no");
    if (path === "/slow") return void setTimeout(() => res.writeHead(200).end("late"), 3000);
    if (path === "/pdf") return void res.writeHead(200, { "content-type": "application/pdf" }).end("%PDF");
    res.writeHead(404, { "content-type": "text/plain" }).end("not found");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, server };
}
