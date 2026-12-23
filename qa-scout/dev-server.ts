// Local stand-in for Vercel: serves public/ and routes /api/scan to the same handler.
// QA_SCOUT_ALLOW_PRIVATE=1 lets tests scan a fixture site on localhost; never set it in production.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { handleScan } from "./src/handler.js";
import { defaultPolicy, type FetchPolicy } from "./src/safe-fetch.js";

const policy: FetchPolicy = process.env.QA_SCOUT_ALLOW_PRIVATE === "1"
  ? { ...defaultPolicy, isBlocked: (ip) => ip === "127.0.0.2" }
  : defaultPolicy;
const types: Record<string, string> = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png" };
const pub = join(import.meta.dirname, "public");
const port = Number(process.env.PORT ?? 3210);

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${port}`);
  if (url.pathname === "/api/scan") {
    const r = await handleScan(new Request(url, { headers: req.headers as Record<string, string> }), policy);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  const path = normalize(join(pub, url.pathname === "/" ? "index.html" : url.pathname));
  if (!path.startsWith(pub)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(path);
    res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
}).listen(port, () => console.log(`QA Scout on http://localhost:${port}`));
