import type { HTMLElement } from "node-html-parser";

export type Severity = "high" | "medium" | "low";
export type Category = "Security" | "Accessibility" | "SEO" | "Performance";

export interface Finding {
  id: string;
  category: Category;
  title: string;
  severity: Severity;
  passed: boolean;
  /** The defect, named as a bug title would name it. */
  bug: string;
  /** What the bot saw. */
  actual: string;
  /** What it should be. */
  expected: string;
  /** How to fix it. */
  fix: string;
  /** Elements or values that triggered it (capped). */
  evidence: string[];
}

export interface PageFacts {
  url: string;
  finalUrl: string;
  status: number;
  headers: Headers;
  setCookies: string[];
  html: string;
  root: HTMLElement;
  bytes: number;
  ms: number;
  /** Result of requesting the http:// version: where it ended up, or null if not tried. */
  httpVersionLandsOn: string | null;
}

const MAX_EVIDENCE = 8;
const snippet = (el: HTMLElement) => {
  const s = el.outerHTML.replace(/\s+/g, " ");
  const open = s.slice(0, s.indexOf(">") + 1) || s;
  return open.length > 160 ? open.slice(0, 157) + "..." : open;
};

type Rule = (p: PageFacts) => Omit<Finding, "id" | "category" | "title" | "bug" | "severity"> & { severity?: Severity };
interface RuleDef { id: string; category: Category; title: string; /** The defect, named for a bug title. */ bug: string; severity: Severity; run: Rule }

const pass = (actual: string, expected = "", fix = ""): ReturnType<Rule> => ({ passed: true, actual, expected, fix, evidence: [] });
const fail = (actual: string, expected: string, fix: string, evidence: string[] = [], severity?: Severity): ReturnType<Rule> =>
  ({ passed: false, actual, expected, fix, evidence: evidence.slice(0, MAX_EVIDENCE), ...(severity ? { severity } : {}) });

function accessibleName(el: HTMLElement, root: HTMLElement): string {
  const aria = el.getAttribute("aria-label")?.trim();
  if (aria) return aria;
  const labelledby = el.getAttribute("aria-labelledby");
  if (labelledby) {
    const t = labelledby.split(/\s+/).map((id) => root.getElementById(id)?.text ?? "").join(" ").trim();
    if (t) return t;
  }
  const text = el.text.replace(/\s+/g, " ").trim();
  if (text) return text;
  const imgAlt = el.querySelectorAll("img[alt], svg[aria-label], [role=img][aria-label]").map((i) => i.getAttribute("alt") ?? i.getAttribute("aria-label") ?? "").join(" ").trim();
  if (imgAlt) return imgAlt;
  if (el.querySelector("svg title")) return el.querySelector("svg title")!.text.trim();
  return el.getAttribute("title")?.trim() ?? el.getAttribute("value")?.trim() ?? "";
}

const RULES: RuleDef[] = [
  // ---------- Security ----------
  {
    id: "SEC-HTTPS", bug: "Page is served over plain HTTP", category: "Security", title: "Page is served over HTTPS", severity: "high",
    run: (p) => p.finalUrl.startsWith("https://") ? pass("Served over HTTPS")
      : fail(`Served over plain HTTP at ${p.finalUrl}`, "The page loads over HTTPS", "Get a TLS certificate (free from your host or Let's Encrypt) and serve the site on https://."),
  },
  {
    id: "SEC-HTTP-REDIRECT", bug: "http:// version does not redirect to HTTPS", category: "Security", title: "The http:// address redirects to HTTPS", severity: "medium",
    run: (p) => {
      if (p.httpVersionLandsOn === null) return pass("Not tested (page is not on HTTPS)");
      return p.httpVersionLandsOn.startsWith("https://") ? pass(`http:// redirects to ${p.httpVersionLandsOn}`)
        : fail(`The http:// version stays on ${p.httpVersionLandsOn || "an unreachable address"}`, "Requests to http:// are redirected to https://", "Add a permanent (301/308) redirect from http:// to https:// at the host or CDN.");
    },
  },
  {
    id: "SEC-HSTS", bug: "Strict-Transport-Security header missing or too short", category: "Security", title: "Strict-Transport-Security header", severity: "medium",
    run: (p) => {
      const v = p.headers.get("strict-transport-security");
      if (!p.finalUrl.startsWith("https://")) return pass("Not applicable (page is not on HTTPS)");
      if (!v) return fail("No Strict-Transport-Security header", "Strict-Transport-Security: max-age=31536000 (or at least 180 days)", "Send `Strict-Transport-Security: max-age=31536000; includeSubDomains` so browsers never fall back to HTTP.");
      const age = Number(/max-age=(\d+)/i.exec(v)?.[1] ?? 0);
      return age >= 15552000 ? pass(v) : fail(`max-age is ${age} seconds (${Math.round(age / 86400)} days)`, "max-age of at least 15552000 (180 days)", "Raise max-age to 31536000 (one year).", [v], "low");
    },
  },
  {
    id: "SEC-CSP", bug: "No effective Content-Security-Policy", category: "Security", title: "Content-Security-Policy header", severity: "medium",
    run: (p) => {
      const v = p.headers.get("content-security-policy");
      if (v) return /unsafe-inline/.test(v) && /script-src[^;]*unsafe-inline/.test(v) && !/nonce-|sha256-/.test(v)
        ? fail("CSP allows inline scripts ('unsafe-inline' in script-src)", "script-src without 'unsafe-inline' (use nonces or hashes)", "Replace 'unsafe-inline' in script-src with nonces or hashes so injected scripts cannot run.", [v.slice(0, 200)], "low")
        : pass(v.slice(0, 120));
      if (p.headers.get("content-security-policy-report-only")) return fail("Only a report-only CSP is sent, so nothing is enforced", "An enforced Content-Security-Policy header", "Once the report-only policy is clean, send the same policy as Content-Security-Policy.", [], "low");
      return fail("No Content-Security-Policy header", "A Content-Security-Policy limiting where scripts, styles and frames can load from", "Add a CSP header, starting with `default-src 'self'` and allowing the specific domains the site needs. It is the main defence against cross-site scripting.");
    },
  },
  {
    id: "SEC-FRAME", bug: "Page can be framed by other sites (clickjacking)", category: "Security", title: "Protected against clickjacking", severity: "medium",
    run: (p) => {
      const xfo = p.headers.get("x-frame-options");
      const csp = p.headers.get("content-security-policy") ?? "";
      if (/frame-ancestors/i.test(csp)) return pass(`CSP frame-ancestors: ${/frame-ancestors[^;]*/i.exec(csp)?.[0]}`);
      if (xfo && /deny|sameorigin/i.test(xfo)) return pass(`X-Frame-Options: ${xfo}`);
      return fail("Any site can load this page inside a frame", "X-Frame-Options: DENY (or SAMEORIGIN), or CSP frame-ancestors", "Send `X-Frame-Options: DENY` or add `frame-ancestors 'none'` to the CSP so attackers cannot overlay the page to trick clicks.");
    },
  },
  {
    id: "SEC-NOSNIFF", bug: "X-Content-Type-Options: nosniff header missing", category: "Security", title: "X-Content-Type-Options: nosniff", severity: "low",
    run: (p) => /nosniff/i.test(p.headers.get("x-content-type-options") ?? "") ? pass("nosniff is set")
      : fail("Header missing", "X-Content-Type-Options: nosniff", "Send `X-Content-Type-Options: nosniff` so browsers do not guess file types (which can turn an upload into a script)."),
  },
  {
    id: "SEC-REFERRER", bug: "Referrer-Policy header missing", category: "Security", title: "Referrer-Policy header", severity: "low",
    run: (p) => p.headers.get("referrer-policy") ? pass(p.headers.get("referrer-policy")!)
      : fail("Header missing (browser default applies)", "Referrer-Policy: strict-origin-when-cross-origin or stricter", "Send `Referrer-Policy: strict-origin-when-cross-origin` so full URLs (which can contain tokens) are not leaked to other sites."),
  },
  {
    id: "SEC-VERSION-LEAK", bug: "Response headers reveal server software versions", category: "Security", title: "Server software versions are not disclosed", severity: "low",
    run: (p) => {
      const leaks = ["server", "x-powered-by", "x-aspnet-version", "x-aspnetmvc-version"]
        .map((h) => [h, p.headers.get(h)] as const)
        .filter(([h, v]) => v && (h !== "server" || /\d/.test(v)))
        .map(([h, v]) => `${h}: ${v}`);
      return leaks.length ? fail(`Headers reveal the software in use: ${leaks.join("; ")}`, "No version numbers or framework names in response headers", "Remove X-Powered-By and version numbers from the Server header; they help attackers pick known exploits.", leaks) : pass("No versions disclosed");
    },
  },
  {
    id: "SEC-COOKIES", bug: "Cookies missing Secure, HttpOnly or SameSite", category: "Security", title: "Cookies use Secure, HttpOnly and SameSite", severity: "medium",
    run: (p) => {
      const bad = p.setCookies.flatMap((c) => {
        const name = c.split("=")[0]!.trim();
        const missing = [!/;\s*secure/i.test(c) && "Secure", !/;\s*httponly/i.test(c) && "HttpOnly", !/;\s*samesite=/i.test(c) && "SameSite"].filter(Boolean);
        return missing.length ? [`${name}: missing ${missing.join(", ")}`] : [];
      });
      if (!p.setCookies.length) return pass("The page sets no cookies");
      return bad.length ? fail(`${bad.length} of ${p.setCookies.length} cookies lack protective flags`, "Every cookie has Secure, HttpOnly (unless scripts must read it) and SameSite", "Add `Secure; HttpOnly; SameSite=Lax` to session and auth cookies.", bad) : pass(`${p.setCookies.length} cookies, all flagged`);
    },
  },
  {
    id: "SEC-MIXED-CONTENT", bug: "Insecure http:// resources on an HTTPS page", category: "Security", title: "No insecure (http://) resources on an HTTPS page", severity: "high",
    run: (p) => {
      if (!p.finalUrl.startsWith("https://")) return pass("Not applicable (page is not on HTTPS)");
      const els = p.root.querySelectorAll("script[src], link[rel~=stylesheet][href], iframe[src], img[src], video[src], audio[src], source[src]")
        .filter((el) => /^http:\/\//i.test(el.getAttribute("src") ?? el.getAttribute("href") ?? ""));
      if (!els.length) return pass("All resources load over HTTPS");
      const active = els.some((e) => ["script", "link", "iframe"].includes(e.tagName.toLowerCase()));
      return fail(`${els.length} resource${els.length > 1 ? "s" : ""} load over plain HTTP`, "Every script, stylesheet, frame and image loads over HTTPS", "Change these URLs to https://. Browsers block insecure scripts and styles outright, which breaks the page.", els.map(snippet), active ? "high" : "medium");
    },
  },
  {
    id: "SEC-FORM-HTTP", bug: "Form submits data over plain HTTP", category: "Security", title: "Forms submit over HTTPS", severity: "high",
    run: (p) => {
      const forms = p.root.querySelectorAll("form[action]").filter((f) => /^http:\/\//i.test(f.getAttribute("action") ?? ""));
      return forms.length ? fail(`${forms.length} form${forms.length > 1 ? "s" : ""} send data over plain HTTP`, "Every form action is https:// or relative", "Change the form action to https:// so what users type cannot be read in transit.", forms.map(snippet)) : pass("No forms post to http://");
    },
  },

  // ---------- Accessibility ----------
  {
    id: "A11Y-LANG", bug: "Page language not declared", category: "Accessibility", title: "Page declares its language", severity: "medium",
    run: (p) => {
      const lang = p.root.querySelector("html")?.getAttribute("lang")?.trim();
      return lang ? pass(`lang="${lang}"`) : fail("<html> has no lang attribute", '<html lang="en"> (or the right language)', "Add a lang attribute to <html> so screen readers pronounce the content correctly (WCAG 3.1.1).");
    },
  },
  {
    id: "A11Y-IMG-ALT", bug: "Images missing alt text", category: "Accessibility", title: "Images have alt text", severity: "medium",
    run: (p) => {
      const imgs = p.root.querySelectorAll("img");
      const missing = imgs.filter((i) => !i.hasAttribute("alt") && i.getAttribute("role") !== "presentation" && i.getAttribute("aria-hidden") !== "true");
      return missing.length ? fail(`${missing.length} of ${imgs.length} images have no alt attribute`, "Every <img> has alt text (alt=\"\" for decorative images)", "Describe each meaningful image in alt; use alt=\"\" for purely decorative ones (WCAG 1.1.1).", missing.map(snippet)) : pass(`${imgs.length} images checked`);
    },
  },
  {
    id: "A11Y-FORM-LABELS", bug: "Form fields have no label", category: "Accessibility", title: "Form fields have labels", severity: "medium",
    run: (p) => {
      const fields = p.root.querySelectorAll("input, select, textarea").filter((f) => !/^(hidden|submit|button|reset|image)$/i.test(f.getAttribute("type") ?? ""));
      const labelled = (f: HTMLElement) => {
        const id = f.getAttribute("id");
        if (id && p.root.querySelectorAll("label[for]").some((l) => l.getAttribute("for") === id)) return true;
        for (let el = f.parentNode as HTMLElement | null; el; el = el.parentNode as HTMLElement | null) if (el.tagName?.toLowerCase() === "label") return true;
        return !!(f.getAttribute("aria-label")?.trim() || f.getAttribute("aria-labelledby") || f.getAttribute("title")?.trim());
      };
      const bad = fields.filter((f) => !labelled(f));
      return bad.length ? fail(`${bad.length} of ${fields.length} form fields have no label`, "Every field has a <label>, aria-label or aria-labelledby (a placeholder is not a label)", "Add a <label for=\"id\"> to each field so screen-reader users know what to type (WCAG 1.3.1, 4.1.2).", bad.map(snippet)) : pass(`${fields.length} fields checked`);
    },
  },
  {
    id: "A11Y-CONTROL-NAMES", bug: "Links or buttons have no accessible name", category: "Accessibility", title: "Links and buttons have accessible names", severity: "medium",
    run: (p) => {
      const els = p.root.querySelectorAll("a[href], button, [role=button]");
      const bad = els.filter((e) => !accessibleName(e, p.root));
      return bad.length ? fail(`${bad.length} links or buttons have no text a screen reader can announce`, "Every link and button has visible text, an aria-label, or an image with alt text", "Icon-only buttons and links need an aria-label (for example aria-label=\"Open menu\").", bad.map(snippet)) : pass(`${els.length} links and buttons checked`);
    },
  },
  {
    id: "A11Y-ZOOM", bug: "Pinch-zoom is disabled", category: "Accessibility", title: "Users can zoom", severity: "medium",
    run: (p) => {
      const v = p.root.querySelector("meta[name=viewport]")?.getAttribute("content") ?? "";
      const max = Number(/maximum-scale\s*=\s*([\d.]+)/i.exec(v)?.[1] ?? 10);
      return /user-scalable\s*=\s*(no|0)/i.test(v) || max < 2
        ? fail("The viewport blocks pinch-zoom", "No user-scalable=no and maximum-scale of at least 2", "Remove user-scalable=no and maximum-scale from the viewport tag; people with low vision need to zoom (WCAG 1.4.4).", [v])
        : pass(v ? "Zoom allowed" : "No viewport restrictions");
    },
  },
  {
    id: "A11Y-DUPLICATE-IDS", bug: "Duplicate element ids", category: "Accessibility", title: "Element ids are unique", severity: "low",
    run: (p) => {
      const seen = new Map<string, number>();
      for (const el of p.root.querySelectorAll("[id]")) seen.set(el.id, (seen.get(el.id) ?? 0) + 1);
      const dups = [...seen].filter(([, n]) => n > 1).map(([id, n]) => `id="${id}" used ${n} times`);
      return dups.length ? fail(`${dups.length} ids are used more than once`, "Each id appears once", "Make ids unique; labels, aria references and in-page links pick the wrong element otherwise.", dups) : pass("All ids unique");
    },
  },
  {
    id: "A11Y-HEADING-ORDER", bug: "Heading levels are skipped", category: "Accessibility", title: "Headings do not skip levels", severity: "low",
    run: (p) => {
      const levels = p.root.querySelectorAll("h1, h2, h3, h4, h5, h6").map((h) => ({ level: Number(h.tagName[1]), el: h }));
      const jumps: string[] = [];
      for (let i = 1; i < levels.length; i++) if (levels[i]!.level > levels[i - 1]!.level + 1) jumps.push(`h${levels[i - 1]!.level} followed by h${levels[i]!.level}: ${snippet(levels[i]!.el)}`);
      return jumps.length ? fail(`${jumps.length} heading level skip${jumps.length > 1 ? "s" : ""}`, "Headings go down one level at a time (h1, h2, h3)", "Use heading levels for structure, not size; style with CSS instead.", jumps) : pass(`${levels.length} headings in order`);
    },
  },

  // ---------- SEO and basics ----------
  {
    id: "SEO-TITLE", bug: "Page title missing or the wrong length", category: "SEO", title: "Page has a useful <title>", severity: "medium",
    run: (p) => {
      const t = p.root.querySelector("title")?.text.trim() ?? "";
      if (!t) return fail("No <title>", "A unique title of 10 to 65 characters", "Add a <title> describing the page; it is the headline in search results and the browser tab.");
      return t.length < 10 || t.length > 65 ? fail(`Title is ${t.length} characters: "${t}"`, "10 to 65 characters, so search engines show it in full", "Rewrite the title to fit 10-65 characters.", [t], "low") : pass(`"${t}"`);
    },
  },
  {
    id: "SEO-DESCRIPTION", bug: "Meta description missing or the wrong length", category: "SEO", title: "Page has a meta description", severity: "low",
    run: (p) => {
      const d = p.root.querySelector("meta[name=description]")?.getAttribute("content")?.trim() ?? "";
      if (!d) return fail("No meta description", "A description of 50 to 170 characters", "Add <meta name=\"description\" content=\"...\">; search engines show it under the title.");
      return d.length < 50 || d.length > 170 ? fail(`Description is ${d.length} characters`, "50 to 170 characters", "Rewrite the description to 50-170 characters.", [d]) : pass(`${d.length} characters`);
    },
  },
  {
    id: "SEO-H1", bug: "Page does not have exactly one h1", category: "SEO", title: "Exactly one <h1>", severity: "low",
    run: (p) => {
      const h1s = p.root.querySelectorAll("h1");
      return h1s.length === 1 ? pass(`"${h1s[0]!.text.trim().slice(0, 80)}"`) : fail(`${h1s.length} <h1> elements`, "One <h1> naming the page", h1s.length ? "Keep one <h1> and turn the others into <h2>." : "Add one <h1> stating what the page is about.", h1s.map(snippet));
    },
  },
  {
    id: "SEO-VIEWPORT", bug: "No mobile viewport meta tag", category: "SEO", title: "Mobile viewport is set", severity: "medium",
    run: (p) => p.root.querySelector("meta[name=viewport]") ? pass("Viewport meta present")
      : fail("No viewport meta tag, so phones show a zoomed-out desktop page", '<meta name="viewport" content="width=device-width, initial-scale=1">', "Add the viewport meta tag to <head>."),
  },
  {
    id: "SEO-NOINDEX", bug: "Page is hidden from search engines (noindex)", category: "SEO", title: "Page is not hidden from search engines", severity: "medium",
    run: (p) => {
      const meta = p.root.querySelector("meta[name=robots]")?.getAttribute("content") ?? "";
      const header = p.headers.get("x-robots-tag") ?? "";
      return /noindex/i.test(meta + header) ? fail("The page tells search engines not to index it", "No noindex on a public page", "Remove noindex if this page should appear in search (it is fine on staging or private pages).", [meta || header]) : pass("Indexable");
    },
  },
  {
    id: "SEO-CANONICAL", bug: "No canonical URL declared", category: "SEO", title: "Canonical URL is declared", severity: "low",
    run: (p) => {
      const c = p.root.querySelector("link[rel=canonical]")?.getAttribute("href");
      return c ? pass(c) : fail("No canonical link", '<link rel="canonical" href="..."> pointing to the preferred address', "Add a canonical link so search engines merge duplicate addresses (with and without www, tracking parameters).");
    },
  },
  {
    id: "SEO-SOCIAL", bug: "Link preview (Open Graph) tags missing", category: "SEO", title: "Link previews (Open Graph) are set", severity: "low",
    run: (p) => {
      const missing = ["og:title", "og:description", "og:image"].filter((k) => !p.root.querySelector(`meta[property="${k}"]`));
      return missing.length ? fail(`Missing ${missing.join(", ")}`, "og:title, og:description and og:image", "Add Open Graph tags so links shared on WhatsApp, LinkedIn and X show a title and image.", missing) : pass("og:title, og:description and og:image present");
    },
  },
  {
    id: "SEO-FAVICON", bug: "No favicon declared", category: "SEO", title: "Favicon is declared", severity: "low",
    run: (p) => p.root.querySelectorAll("link[rel]").some((l) => /icon/i.test(l.getAttribute("rel") ?? "")) ? pass("Icon link present")
      : fail("No <link rel=\"icon\">", "A favicon link in <head>", "Add <link rel=\"icon\" href=\"/favicon.svg\">; browsers otherwise request /favicon.ico and may get a 404."),
  },

  // ---------- Performance ----------
  {
    id: "PERF-RESPONSE-TIME", bug: "Slow server response", category: "Performance", title: "Server responds quickly", severity: "low",
    run: (p) => p.ms <= 1500 ? pass(`${p.ms} ms`) : fail(`The HTML took ${p.ms} ms to arrive (measured from the scanner's server)`, "Under 1500 ms", "Cache the page at the CDN, or check for slow database calls or cold starts.", [`${p.ms} ms`], p.ms > 4000 ? "medium" : "low"),
  },
  {
    id: "PERF-HTML-SIZE", bug: "HTML is too large", category: "Performance", title: "HTML is a reasonable size", severity: "low",
    run: (p) => p.bytes <= 500_000 ? pass(`${Math.round(p.bytes / 1024)} KB`) : fail(`HTML is ${Math.round(p.bytes / 1024)} KB`, "Under 500 KB of HTML", "Move inlined data, SVGs and styles into cached files, or paginate long lists."),
  },
  {
    id: "PERF-COMPRESSION", bug: "HTML is sent uncompressed", category: "Performance", title: "Text is compressed", severity: "low",
    run: (p) => {
      const enc = p.headers.get("content-encoding") ?? "";
      if (/br|gzip|zstd|deflate/i.test(enc)) return pass(`content-encoding: ${enc}`);
      return p.bytes < 1500 ? pass("Too small to matter") : fail("HTML is sent uncompressed", "content-encoding: br or gzip", "Turn on gzip or Brotli compression at the server or CDN; it typically cuts HTML size by 70%.");
    },
  },
  {
    id: "PERF-BLOCKING-SCRIPTS", bug: "Render-blocking scripts in head", category: "Performance", title: "Scripts in <head> do not block rendering", severity: "low",
    run: (p) => {
      // nomodule scripts are legacy fallbacks that modern browsers never download, so they cannot block.
      const blocking = p.root.querySelectorAll("head script[src]").filter((s) => !s.hasAttribute("async") && !s.hasAttribute("defer") && !s.hasAttribute("nomodule") && s.getAttribute("type") !== "module");
      return blocking.length ? fail(`${blocking.length} script${blocking.length > 1 ? "s" : ""} in <head> ${blocking.length > 1 ? "pause" : "pauses"} page rendering`, "Scripts in <head> use defer, async or type=module", "Add defer to these script tags so the page can draw while they download.", blocking.map(snippet)) : pass("No render-blocking scripts");
    },
  },
];

export const RULE_IDS = RULES.map((r) => r.id);

export function audit(p: PageFacts): Finding[] {
  return RULES.map((r) => {
    const out = r.run(p);
    return { ...out, id: r.id, category: r.category, title: r.title, bug: r.bug, severity: out.severity ?? r.severity };
  });
}

/** Looks like a page that builds its content with JavaScript, so the HTML holds little. */
export function looksClientRendered(root: HTMLElement): boolean {
  const body = root.querySelector("body");
  if (!body) return false;
  const text = body.text.replace(/\s+/g, " ").trim();
  return text.length < 200 && body.querySelectorAll("script").length > 0 && !!body.querySelector("#root, #app, #__next, [data-reactroot], #___gatsby");
}
