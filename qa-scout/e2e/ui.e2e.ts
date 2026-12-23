// Browser test: drives the real page against the dev server and the fixture site.
// Run with `npm run test:e2e` (needs Playwright's Chromium installed).
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { startFixtureSite } from "../test/fixture-site.js";

const { chromium } = createRequire(import.meta.url)("playwright") as typeof import("playwright");
const shots = process.env.SHOTS_DIR;

const { base, server } = await startFixtureSite();
const port = 3211;
const dev = spawn(process.execPath, ["--import", "tsx", "dev-server.ts"], {
  env: { ...process.env, PORT: String(port), QA_SCOUT_ALLOW_PRIVATE: "1", QA_SCOUT_ALLOW_ANY_PORT: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
await new Promise<void>((resolve, reject) => {
  dev.stdout!.on("data", (d) => String(d).includes("QA Scout on") && resolve());
  dev.on("exit", (c) => reject(new Error(`dev server exited ${c}`)));
});

const browser = await chromium.launch();
let failures = 0;
const step = async (name: string, fn: () => Promise<void>) => {
  try { await fn(); console.log(`  ok   ${name}`); } catch (e) { failures++; console.log(`  FAIL ${name}\n       ${(e as Error).message.split("\n")[0]}`); }
};

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const dialogs: string[] = [];
  page.on("dialog", (d) => { dialogs.push(d.message()); void d.dismiss(); });
  const consoleErrors: string[] = [];
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  await page.goto(`http://localhost:${port}/`);

  await step("empty submit shows a clear error", async () => {
    await page.click("#go");
    assert.match(await page.textContent("#error") ?? "", /Paste the address/);
  });

  await step("a private address is refused with an explanation", async () => {
    await page.fill("#url", "http://127.0.0.2/admin"); // the address test mode treats as internal
    await page.click("#go");
    await page.waitForFunction(() => /private/.test(document.getElementById("error")!.textContent ?? ""), null, { timeout: 10_000 });
    assert.match(await page.textContent("#error") ?? "", /private, local or reserved/);
  });

  await step("scanning the defect page shows score, counts and bug reports", async () => {
    await page.fill("#url", `${base}/bad`);
    await page.click("#go");
    await page.waitForSelector("#results:not([hidden])", { timeout: 30_000 });
    assert.equal(await page.isVisible("#loading"), false, "the loading spinner is gone once results show");
    const score = Number(await page.textContent("#score"));
    assert.ok(score < 40, `score ${score}`);
    assert.ok(Number(await page.textContent("#n-broken")) >= 4);
    assert.ok((await page.locator("#panel-bugs .bug").count()) >= 8);
    assert.match(page.url(), /\?url=/, "the scanned URL is kept in the address bar for sharing");
    if (shots) await page.screenshot({ path: `${shots}/results.png`, fullPage: false });
  });

  await step("hostile content from the scanned page is shown as text, never run", async () => {
    await page.click("#tab-checks");
    await page.click("#tab-bugs");
    assert.deepEqual(dialogs, []);
    assert.equal(await page.locator("#panel-bugs img").count(), 0, "no <img> injected from evidence strings");
  });

  await step("tabs switch with the keyboard", async () => {
    await page.focus("#tab-bugs");
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.getAttribute("#tab-checks", "aria-selected"), "true");
    assert.equal(await page.isHidden("#panel-bugs"), true);
    assert.ok((await page.locator("#panel-checks tbody tr").count()) === 30);
    await page.keyboard.press("ArrowRight");
    assert.ok((await page.locator("#panel-links tbody tr").count()) >= 8);
    assert.match(await page.textContent("#panel-links tbody tr:first-child") ?? "", /Broken/);
    if (shots) await page.screenshot({ path: `${shots}/links.png` });
  });

  await step("bug reports download as Markdown", async () => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#dl-md")]);
    const path = await download.path();
    const text = (await import("node:fs")).readFileSync(path!, "utf8");
    assert.match(text, /## Bug 1: /);
    assert.match(text, /\*\*Steps to reproduce\*\*/);
  });

  await step("opening a shared ?url= link runs the scan", async () => {
    const p2 = await browser.newPage();
    await p2.goto(`http://localhost:${port}/?url=${encodeURIComponent(`${base}/good`)}`);
    await p2.waitForSelector("#results:not([hidden])", { timeout: 30_000 });
    assert.equal(await p2.textContent("#n-broken"), "0");
    await p2.close();
  });

  await step("works on a phone-sized screen", async () => {
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await phone.goto(`http://localhost:${port}/?url=${encodeURIComponent(`${base}/bad`)}`);
    await phone.waitForSelector("#results:not([hidden])", { timeout: 30_000 });
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `page scrolls sideways by ${overflow}px`);
    if (shots) await phone.screenshot({ path: `${shots}/phone.png` });
    await phone.close();
  });

  await step("no console errors", async () => assert.deepEqual(consoleErrors.filter((e) => !/status of 4\d\d/.test(e)), []));
} finally {
  await browser.close();
  dev.kill();
  server.close();
}
console.log(failures ? `\n${failures} browser check(s) failed` : "\nAll browser checks passed");
process.exit(failures ? 1 : 0);
