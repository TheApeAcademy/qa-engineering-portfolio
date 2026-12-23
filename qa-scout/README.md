# QA Scout

**Live: https://qa-scout.vercel.app**

A QA bot with two jobs:

1. **Scan a web page.** It checks every link on the page (links, images, scripts, stylesheets, icons, frames; up to 120, redirects followed) and runs 30 checks: 11 security, 7 accessibility, 8 SEO and 4 performance.
2. **Write the bug reports.** Every failure becomes a bug report in the format developers expect: title, severity, steps to reproduce, expected, actual, evidence and a suggested fix. Copy it as Markdown into Jira, Linear or GitHub, or download it.

No AI and no paid API: every check is a deterministic rule, so the same page always gives the same result.

## Use it

- **In the browser:** paste a URL at https://qa-scout.vercel.app. A scan link such as `https://qa-scout.vercel.app/?url=https://example.com` can be shared.
- **As an API:** `GET /api/scan?url=https://your-site.com` returns JSON (add `&format=markdown` for the bug reports alone).
- **In CI:** fail a deploy that ships broken links or high-severity issues:

```bash
curl -s "https://qa-scout.vercel.app/api/scan?url=https://your-site.com" \
  | jq -e '.summary.links.broken == 0 and .summary.issues.high == 0'
```

## What it checks

| Area | Checks |
|---|---|
| Links | Every link and resource: OK, redirected (link to the final address instead), broken (404/410/5xx, dead domain, bad certificate, redirect loop), or "check by hand" when a site blocks bots (401/403/429/999) or times out. A HEAD that fails is retried as GET, because many servers mishandle HEAD. |
| Security | HTTPS; http:// redirects to https://; HSTS max-age; Content-Security-Policy (and inline-script loopholes); clickjacking protection; nosniff; Referrer-Policy; leaked server versions; cookie Secure/HttpOnly/SameSite; mixed content (scripts rated higher than images); forms posting over HTTP |
| Accessibility | Page language; image alt text (alt="" accepted for decoration); form labels (a placeholder is not a label); links and buttons with no accessible name; zoom blocking; duplicate ids; skipped heading levels |
| SEO | Title length; meta description; one h1; mobile viewport; noindex; canonical; Open Graph link previews; favicon |
| Performance | Response time; HTML size; compression; render-blocking scripts in head |

Each finding has a severity (high, medium, low). The score is 100 minus a weighted count of failures (high 15, medium 7, low 3; broken links up to 30), floored at 0.

## Safety: it fetches URLs strangers type in

That makes it a server-side request forgery target, so:

- **Private, local and reserved addresses are refused**, IPv4 and IPv6, including IPv4-mapped IPv6, cloud metadata (169.254.169.254) and numeric tricks like `http://2130706433/`.
- **The check runs at connect time on the resolved address**, through a custom DNS lookup, so a public hostname that resolves to a private address (or changes between lookups) is still refused. Every redirect hop is checked again.
- Only http and https on ports 80 and 443, no credentials in URLs, 5 redirects max, 3 MB of HTML max, timeouts on every request, 120 links and 40 seconds per scan, 8 scans per minute per visitor.
- Everything from the scanned page reaches the browser through `textContent`, never `innerHTML`, so a page cannot inject script into the report. The site itself sends a strict CSP.
- Nothing is stored.

## Limits, stated honestly

- It reads the HTML and headers the server sends. It does not run the page's JavaScript, so links added by scripts are missed; it says so when a page looks client-rendered.
- Results are a starting point for a tester, not a replacement for one: "check by hand" exists because a bot cannot tell a blocked request from a broken page.

## How it is tested

100 unit and integration tests plus a browser test suite:

- **A fixture site with planted defects** (`test/fixture-site.ts`): a clean page that must produce zero false positives, and a broken page where every planted defect must be found and every link classified correctly.
- **SSRF guard tests:** 23 blocked address forms, public addresses allowed, a redirect into an internal address refused, redirect loops stopped.
- **Browser tests** (`e2e/ui.e2e.ts`, Playwright): scanning, keyboard tab navigation, Markdown download, shared links, a 390 px phone screen with no sideways scroll, no console errors, and a page whose content tries to inject script.

Writing these found real bugs, now fixed and covered by tests: the loading spinner never disappeared (CSS `display` overrode the `hidden` attribute), and markup inside `<title>` was being counted as a real image.

```bash
npm ci
npm test           # unit and integration
npm run test:e2e   # browser tests (needs Playwright's Chromium)
npm run dev        # http://localhost:3210
```

Built with TypeScript, Node 22, undici and node-html-parser; hosted on Vercel.
