import type { Finding } from "./audit.js";
import type { CheckedLink } from "./links.js";
import type { ScanResult } from "./scan.js";

/**
 * Job two: turn findings into bug reports in the format a developer can act on without
 * asking questions: title, severity, steps to reproduce, expected, actual, evidence, fix.
 */
export interface BugReport {
  title: string;
  severity: "high" | "medium" | "low";
  area: string;
  steps: string[];
  expected: string;
  actual: string;
  evidence: string[];
  fix: string;
}

const order = { high: 0, medium: 1, low: 2 } as const;

const PAGE_SOURCE_RULES = new Set(["SEC-MIXED-CONTENT", "SEC-FORM-HTTP"]);
function headerStep(f: Finding): string | null {
  return f.category === "Security" && !PAGE_SOURCE_RULES.has(f.id)
    ? "Open the browser developer tools, Network tab, reload, and select the page's own request to see the response headers"
    : null;
}

export function findingToBug(f: Finding, url: string): BugReport {
  const steps = [`Open ${url}`];
  const h = headerStep(f);
  if (h) steps.push(h);
  else if (f.category !== "Performance") steps.push("View the page source (Ctrl+U) or inspect the elements listed under Evidence");
  else if (f.category === "Performance") steps.push("Open developer tools, Network tab, and reload");
  return { title: `[${f.category}] ${f.bug}`, severity: f.severity, area: f.category, steps, expected: f.expected, actual: f.actual, evidence: f.evidence, fix: f.fix };
}

export function linksToBugs(links: CheckedLink[], url: string): BugReport[] {
  const broken = links.filter((l) => l.status === "broken");
  if (!broken.length) return [];
  const byKind = (k: CheckedLink["kind"]) => broken.filter((l) => l.kind === k);
  const bugs: BugReport[] = [];
  const pages = byKind("link");
  const assets = broken.filter((l) => l.kind !== "link");
  if (assets.length) {
    bugs.push({
      title: `${assets.length} page resource${assets.length > 1 ? "s" : ""} fail to load (images, scripts or styles)`,
      severity: assets.some((a) => a.kind === "script" || a.kind === "stylesheet") ? "high" : "medium",
      area: "Broken links",
      steps: [`Open ${url}`, "Open developer tools, Network tab, reload, and filter by status 4xx/5xx"],
      expected: "Every image, script and stylesheet the page references loads (HTTP 200)",
      actual: assets.map((a) => `${a.kind} ${a.url}: ${a.note}`).join("; "),
      evidence: assets.map((a) => `${a.raw} (${a.httpStatus ?? a.note})`),
      fix: "Restore the missing files or update the paths in the HTML.",
    });
  }
  if (pages.length) {
    bugs.push({
      title: `${pages.length} broken link${pages.length > 1 ? "s" : ""} on the page`,
      severity: pages.length >= 3 ? "medium" : "low",
      area: "Broken links",
      steps: [`Open ${url}`, ...pages.slice(0, 3).map((p) => `Click the link "${p.text || p.raw}"`)],
      expected: "Each link opens a working page",
      actual: pages.map((p) => `${p.url}: ${p.note}`).join("; "),
      evidence: pages.map((p) => `"${p.text || "(no text)"}" -> ${p.raw}${p.count > 1 ? ` (appears ${p.count} times)` : ""}`),
      fix: "Update each link to the page's current address, or remove it. Add a redirect on the server if the page moved.",
    });
  }
  return bugs;
}

export function bugReports(r: ScanResult): BugReport[] {
  return [...linksToBugs(r.links, r.finalUrl), ...r.findings.filter((f) => !f.passed).map((f) => findingToBug(f, r.finalUrl))]
    .sort((a, b) => order[a.severity] - order[b.severity]);
}

// Escapes Markdown control characters but keeps `code spans`, which the fix texts use on purpose.
const md = (s: string) => s.replace(/([\\*_[\]<>|])/g, "\\$1");
const code = (s: string) => "`" + s.replace(/`/g, "'") + "`";

export function toMarkdown(r: ScanResult): string {
  const bugs = bugReports(r);
  const out: string[] = [];
  out.push(`# QA Scout report: ${md(r.finalUrl)}`, "");
  out.push(`Scanned ${r.scannedAt.replace("T", " ").slice(0, 16)} UTC. Score **${r.score}/100**. ` +
    `${r.summary.issues.high} high, ${r.summary.issues.medium} medium and ${r.summary.issues.low} low issues; ` +
    `${r.summary.rulesPassed} of ${r.summary.rulesTotal} checks passed; ` +
    `${r.summary.links.broken} broken of ${r.summary.links.total} links.`, "");
  for (const n of r.notes) out.push(`> ${md(n)}`, "");
  if (!bugs.length) out.push("No bugs found. Every check passed.", "");
  bugs.forEach((b, i) => {
    out.push(`## Bug ${i + 1}: ${md(b.title)}`, "");
    out.push(`**Severity:** ${b.severity}  `, `**Area:** ${b.area}`, "");
    out.push("**Steps to reproduce**", "", ...b.steps.map((s, j) => `${j + 1}. ${md(s)}`), "");
    out.push(`**Expected:** ${md(b.expected)}`, "", `**Actual:** ${md(b.actual)}`, "");
    if (b.evidence.length) out.push("**Evidence**", "", ...b.evidence.map((e) => `- ${code(e)}`), "");
    out.push(`**Suggested fix:** ${md(b.fix)}`, "");
  });
  out.push("---", "Found by QA Scout, an automated check of the page's HTML and response headers. Confirm each item before filing; automated checks do not replace manual testing.", "");
  return out.join("\n");
}
