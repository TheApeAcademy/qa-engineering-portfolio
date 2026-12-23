# CV facts

Every claim usable on a CV or LinkedIn, with where to prove it. If it is not in this list, do not claim it. Dates: 2026-12-03 unless stated.

## Verified claims

| # | Claim (CV wording) | Proof |
|---|---|---|
| 1 | Designed and ran security testing of a multi-tenant children's platform in production: 0 cross-tenant rows across 68 tables and 5 roles | `products/champzz/04-execution-log.md` Runs 010, 013; evidence JSON |
| 2 | Built an access-control matrix of 108 role × page checks; all matched the specification | Run 012, `evidence/2026-12-03-role-matrix-live.json` |
| 3 | Tested 27 PostgreSQL security-definer functions for broken object-level authorisation, with before/after checksums; found 1 information leak | Run 011 |
| 4 | Found and documented 4 Medium and 1 Low defects, including sign-up abuse (35 accounts in 260 s) and account enumeration | `products/champzz/05-defects.md` |
| 5 | Restored a product's test suites to green: pgTAP 1,142/1,142 (from 1,134/1,141) and Playwright end-to-end 60/60 (from 46/60), triaging 21 failures (0 product bugs) | Runs 001–006 |
| 6 | Built a Playwright TypeScript framework (page objects, fixtures, tags, per-product projects) with 168 UI, API and accessibility tests | `automation/playwright/`, `automation/evidence/` |
| 7 | Built a Selenium 4 + Cucumber + JUnit 5 framework in Java 21 with page objects; 18/18 scenarios passing | `automation/selenium-java/reports/2026-12-03-mvn-test-summary.txt` |
| 8 | API testing with Playwright and Postman/Newman (Restful-Booker: 35 Playwright tests, 37/37 Newman assertions) | `practice/restful-booker/evidence/` |
| 9 | Accessibility testing with axe-core (WCAG 2.1 AA): 9 pages, 3 failing, defect logged with fixes | `products/champzz/08-performance-accessibility.md` |
| 10 | Built 2 QA tools in TypeScript: a bug report generator (60 unit tests) that matched manual triage on 10 of 10 root causes, and a test case generator using equivalence partitioning, boundary values, decision tables and pairwise testing (44 unit tests) | `bots/` |
| 11 | Code review of 18 deployed serverless functions; 6 security findings (OWASP API Top 10) | `products/doberman/02-code-review-findings.md` (status: code review, not reproduced live) |
| 12 | Wrote test plans and 113 manual test cases for Spotify, Amazon and Tinder; executed 17 Spotify cases (14 Pass, 3 Invalid) | `case-studies/` |
| 13 | Test documentation to IEEE 829-style structure: strategy, plan, traced cases, execution log, defect reports, summary report | `products/champzz/` |
| 14 | CI with GitHub Actions for Playwright, Selenium and unit tests, green on main | `.github/workflows/`; run 47284185858: Playwright 146 passed, 22 skipped (Spotify needs credentials); Selenium 18 run, 16 passed, 2 skipped (Champzz QA secrets not set); bot unit tests passed |
| 15 | Built and deployed QA Scout (qa-scout.vercel.app): a QA bot that checks any web page for broken links and 30 security, accessibility, SEO and performance rules, and writes each failure as a bug report; SSRF-protected; 100 automated tests plus Playwright browser tests | `qa-scout/` (tests in `qa-scout/test/`, browser tests in `qa-scout/e2e/`); live at https://qa-scout.vercel.app; `.github/workflows/qa-scout-tests.yml` |
| 16 | Directed the build of a four-agent automated QA suite (API, data integrity, security, UI and accessibility) for a Next.js and Supabase voting app, using Playwright, axe-core and SQL tests; latest run 123 of 124 checks passed | `products/this-or-that/`; suite in github.com/TheApeAcademy/this-or-that- `qa/`. Wording: "directed" / "built with AI agents", never "hand-wrote" |
| 17 | Found and fixed a critical access-control flaw that let any user make themselves an administrator, before public launch | `products/this-or-that/README.md` §3 (fixed and live) |
| 18 | Caught a live photo outage through post-release checking that every automated test had missed, and added that check to the release process | `products/this-or-that/README.md` §3; `qa/README.md` in the app repo |

## Tools: claim only these

Playwright (TypeScript), Selenium WebDriver 4 (Java), Cucumber (BDD/Gherkin), JUnit 5, Maven, Postman, Newman, axe-core, pgTAP, PostgreSQL / Supabase (RLS), Node.js, TypeScript, Vitest, Git, GitHub Actions, Vercel, PostgREST, Claude Code agents.

## Do not claim

| Not done | Why |
|---|---|
| Cypress, k6, Lighthouse, JMeter, ZAP scans | Not run |
| Load or performance testing | Not run |
| DOBERMAN findings as "confirmed" | Code review only |
| Amazon and Tinder results | Not executed yet |
| Live Spotify API results | Waiting for developer credentials |
| This or That vote-manipulation and birthdate fixes as "fixed" | Fixes written, not released yet; Banks confirms when live |
| This or That as "complete" or "full" QA | Payments, email, passkeys, Safari, real phones, load and most journeys not tested |
