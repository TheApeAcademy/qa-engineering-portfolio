# QA Engineering Portfolio: Joshua Bankole

Software testing work on real products I built and run, plus practice suites and case studies. Every number below comes from a run recorded in this repository, with the evidence file linked.

**Stack:** Playwright (TypeScript) · Selenium 4 (Java 21) + Cucumber + JUnit 5 · Postman/Newman · axe-core · pgTAP · GitHub Actions · Supabase / PostgreSQL · Node.js

## Highlights

| | |
|---|---|
| **Champzz**, a multi-tenant platform for kids' clubs, tested in production with every role | 0 rows leaked across 68 tables × 5 roles; 108 of 108 role checks as specified; 4 Medium + 1 Low defects found and documented |
| Product test suites brought back to green | pgTAP 1,134/1,141 → **1,142/1,142**; end-to-end 46/60 → **60/60**; 21 failures triaged, 0 were product bugs |
| Playwright framework (page objects, fixtures, tags, one project per product) | 168 tests; SauceDemo 85, Restful-Booker API 35, Champzz 26, Spotify API 22 |
| Selenium Java + Cucumber | **18/18** scenarios (91 steps): Champzz login, Zebraish form validation, SauceDemo checkout |
| **This or That**, pre-launch QA by a four-agent AI test team ([case study](products/this-or-that/)) | **123 of 124** checks; caught a self-made-admin flaw before launch and a live photo outage the tests missed |
| **[QA Scout](https://qa-scout.vercel.app)**, a live bot: paste any page, get broken links and 30 security, accessibility, SEO and performance checks, written up as bug reports | 100 automated tests + Playwright browser tests; SSRF-safe; [`qa-scout/`](qa-scout/) |
| QA tools built from scratch | Bug report bot (60 unit tests), test case generator (44 unit tests) |

## Repository map

| Folder | What is in it |
|---|---|
| [`products/champzz/`](products/champzz/) | Full QA pack: product analysis, strategy, plan, 72 traced test cases, execution log (Runs 001–013), defects, API testing, security assessment, accessibility, summary report, interview notes |
| [`products/this-or-that/`](products/this-or-that/) | Case study and latest report: four-agent QA suite (API, integrity, security, UI) on a voting app |
| [`products/doberman/`](products/doberman/) | Code review of 18 deployed edge functions: 6 security findings (not yet reproduced live) |
| [`products/zebraish/`](products/zebraish/) | Scope decision; security headers capture |
| [`automation/playwright/`](automation/playwright/) | Playwright TypeScript framework: UI, API and accessibility tests |
| [`automation/selenium-java/`](automation/selenium-java/) | Selenium 4 + Cucumber + JUnit 5, page objects, headless Chromium |
| [`automation/postman/`](automation/postman/) | Restful-Booker collection, run with Newman (37/37 assertions) |
| [`automation/probes/`](automation/probes/) | 13 security probes used on Champzz production (tenant isolation, role matrix, escalation, sign-up abuse) |
| [`qa-scout/`](qa-scout/) | QA Scout: live page-checking bot that writes bug reports (Vercel, TypeScript) |
| [`bots/`](bots/) | Bug report bot and test case generator (TypeScript, Vitest) |
| [`case-studies/`](case-studies/) | Spotify (38 cases, 17 executed), Amazon (39), Tinder (36): market analysis, test plan, manual cases, exploratory charters |
| [`practice/`](practice/) | SauceDemo and Restful-Booker run evidence; known defects SD-001–016, RB-001–005 |
| [`docs/`](docs/) | Inventory, severity and priority definitions |

## Champzz in one paragraph

Champzz stores children's data for many separate clubs in one database, so the worst failure is one club seeing another's children. I tested that at all three places access is enforced: page guards (27 pages × 4 callers), row-level security (68 tables, read as anonymous, two club admins, a parent and a kid, all created through the real UI), and 27 security-definer database functions, with checksums before and after every write test. Nothing leaked. The work did find sign-up abuse (35 accounts in 260 seconds on production, approved test, cleaned up afterwards), account enumeration on sign-up, a missing Content-Security-Policy, accessibility failures on 3 public pages, and an information leak in one database function. Start with the [summary report](products/champzz/09-test-summary-report.md).

## Running the tests

```bash
# Playwright
cd automation/playwright && npm ci && npx playwright test --project=saucedemo-chromium --project=restful-booker-api

# Selenium + Cucumber
cd automation/selenium-java && mvn -B test

# Bots
cd bots/bug-report-bot && npm ci && npm test
```

CI: [`.github/workflows/tests.yml`](.github/workflows/tests.yml) runs Playwright and Selenium on every push; [`bots-unit-tests.yml`](.github/workflows/bots-unit-tests.yml) runs the bots' unit tests. Green on main ([run 47284185858](https://github.com/TheApeAcademy/qa-engineering-portfolio/actions/runs/47284185858)): Playwright 146 passed and 22 skipped, Selenium 16 of 18 scenarios passed with 2 skipped. The skipped tests need credentials that CI does not have yet.
