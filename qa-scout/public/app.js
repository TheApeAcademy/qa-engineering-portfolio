// Everything from the scanned site is untrusted, so it only ever reaches the page through
// textContent and attributes set with setAttribute, never innerHTML.
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else n.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) n.append(k);
  return n;
};

const form = $("scan-form"), input = $("url"), go = $("go"), errorBox = $("error");
let last = null;

const STEPS = ["Loading the page...", "Reading the HTML and headers...", "Checking every link...", "Running 30 checks...", "Writing bug reports..."];

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = false;
}

async function run(url) {
  errorBox.hidden = true;
  $("results").hidden = true;
  $("loading").hidden = false;
  go.disabled = true;
  let step = 0;
  $("loading-text").textContent = STEPS[0];
  const timer = setInterval(() => { step = Math.min(step + 1, STEPS.length - 1); $("loading-text").textContent = STEPS[step]; }, 2500);
  try {
    const res = await fetch(`/api/scan?url=${encodeURIComponent(url)}`);
    const data = await res.json().catch(() => ({ error: `The scanner returned an unexpected response (${res.status}).` }));
    if (!res.ok) throw new Error(data.error || `Scan failed (${res.status})`);
    last = data;
    render(data);
    const u = new URL(location.href);
    u.searchParams.set("url", url);
    history.replaceState(null, "", u);
  } catch (e) {
    showError(e.message === "Failed to fetch" ? "Could not reach the scanner. Check your connection and try again." : e.message);
  } finally {
    clearInterval(timer);
    $("loading").hidden = true;
    go.disabled = false;
  }
}

function render(d) {
  $("results").hidden = false;
  $("score").textContent = d.score;
  const ring = $("score-ring");
  ring.style.stroke = d.score >= 80 ? "var(--ok)" : d.score >= 50 ? "var(--medium)" : "var(--high)";
  requestAnimationFrame(() => { ring.style.strokeDashoffset = String(326.7 * (1 - d.score / 100)); });
  const a = $("scanned-url");
  a.textContent = d.finalUrl;
  a.setAttribute("href", d.finalUrl);
  $("n-high").textContent = d.summary.issues.high;
  $("n-medium").textContent = d.summary.issues.medium;
  $("n-low").textContent = d.summary.issues.low;
  $("n-broken").textContent = d.summary.links.broken;
  $("meta").textContent = `${d.summary.rulesPassed} of ${d.summary.rulesTotal} checks passed · ${d.summary.links.total} links found · scanned in ${(d.durationMs / 1000).toFixed(1)} s`;
  $("notes").replaceChildren(...d.notes.map((n) => el("li", { text: n })));

  $("c-bugs").textContent = `(${d.bugReports.length})`;
  $("c-checks").textContent = `(${d.summary.rulesTotal})`;
  $("c-links").textContent = `(${d.summary.links.total})`;

  $("panel-bugs").replaceChildren(...(d.bugReports.length ? d.bugReports.map(bugCard) : [el("p", { class: "empty", text: "No bugs found. Every check passed and no links are broken." })]));
  renderChecks(d.findings);
  renderLinks(d.links);
  selectTab("tab-bugs");
  $("results").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}

function bugCard(b, i) {
  const dl = el("dl", {},
    el("dt", { text: "Steps" }), el("dd", {}, el("ol", {}, ...b.steps.map((s) => el("li", { text: s })))),
    el("dt", { text: "Expected" }), el("dd", { text: b.expected }),
    el("dt", { text: "Actual" }), el("dd", { text: b.actual }),
    b.evidence.length ? el("dt", { text: "Evidence" }) : null,
    b.evidence.length ? el("dd", {}, el("ul", { class: "ev" }, ...b.evidence.map((e) => el("li", {}, el("code", { text: e }))))) : null,
    el("dt", { text: "Suggested fix" }), el("dd", { text: b.fix }),
  );
  return el("article", { class: "bug" }, el("h3", {}, el("span", { class: `sev ${b.severity}`, text: b.severity }), el("span", { text: `${i + 1}. ${b.title}` })), dl);
}

function renderChecks(findings) {
  const panel = $("panel-checks");
  panel.replaceChildren();
  for (const cat of ["Security", "Accessibility", "SEO", "Performance"]) {
    const rows = findings.filter((f) => f.category === cat);
    panel.append(el("h3", { class: "cat", text: `${cat} · ${rows.filter((r) => r.passed).length}/${rows.length} passed` }));
    panel.append(el("table", {},
      el("thead", {}, el("tr", {}, el("th", { text: "Result" }), el("th", { text: "Check" }), el("th", { text: "What QA Scout saw" }))),
      el("tbody", {}, ...rows.map((f) => el("tr", {},
        el("td", {}, el("span", { class: `st ${f.passed ? "pass" : "fail"}`, text: f.passed ? "Pass" : `Fail · ${f.severity}` })),
        el("td", { text: f.title }),
        el("td", { text: f.actual }),
      ))),
    ));
  }
}

const LINK_LABEL = { ok: "OK", redirected: "Redirects", broken: "Broken", unverified: "Check by hand", blocked: "Blocked", "not-checked": "Not checked" };
const LINK_ORDER = { broken: 0, unverified: 1, redirected: 2, blocked: 3, "not-checked": 4, ok: 5 };

function renderLinks(links) {
  const sorted = [...links].sort((a, b) => LINK_ORDER[a.status] - LINK_ORDER[b.status]);
  $("panel-links").replaceChildren(sorted.length ? el("table", { class: "links-table" },
    el("thead", {}, el("tr", {}, el("th", { text: "Status" }), el("th", { text: "URL" }), el("th", { text: "Type" }), el("th", { text: "Detail" }))),
    el("tbody", {}, ...sorted.map((l) => el("tr", {},
      el("td", {}, el("span", { class: `st ${l.status}`, text: LINK_LABEL[l.status] + (l.httpStatus ? ` ${l.httpStatus}` : "") })),
      el("td", { class: "url", text: l.url }),
      el("td", { text: l.kind }),
      el("td", { text: l.note }),
    ))),
  ) : el("p", { class: "empty", text: "No links found in the page's HTML." }));
}

function selectTab(id) {
  for (const t of document.querySelectorAll("[role=tab]")) {
    const on = t.id === id;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute("aria-controls")).hidden = !on;
  }
}

document.querySelector(".tabs").addEventListener("click", (e) => { const t = e.target.closest("[role=tab]"); if (t) selectTab(t.id); });
document.querySelector(".tabs").addEventListener("keydown", (e) => {
  const tabs = [...document.querySelectorAll("[role=tab]")];
  const i = tabs.indexOf(document.activeElement);
  if (i < 0 || !["ArrowRight", "ArrowLeft"].includes(e.key)) return;
  const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
  selectTab(next.id);
  next.focus();
});

function download(name, text, type) {
  const a = el("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
}
const slug = () => new URL(last.finalUrl).hostname.replace(/[^a-z0-9.-]/gi, "");

$("copy-md").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  try {
    await navigator.clipboard.writeText(last.markdown);
    btn.textContent = "Copied";
  } catch {
    btn.textContent = "Copy failed: use Download .md";
  }
  setTimeout(() => { btn.textContent = "Copy bug reports (Markdown)"; }, 2000);
});
$("dl-md").addEventListener("click", () => download(`qa-scout-${slug()}.md`, last.markdown, "text/markdown"));
$("dl-json").addEventListener("click", () => {
  const { markdown, ...rest } = last;
  download(`qa-scout-${slug()}.json`, JSON.stringify(rest, null, 2), "application/json");
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const url = input.value.trim();
  if (!url) return showError("Paste the address of a page to scan.");
  run(url);
});
for (const c of document.querySelectorAll(".chip")) c.addEventListener("click", () => { input.value = c.dataset.url; run(c.dataset.url); });

const preset = new URL(location.href).searchParams.get("url");
if (preset) { input.value = preset; run(preset); }
