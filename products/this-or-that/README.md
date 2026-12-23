# This or That: pre-launch QA with an AI agent team

**23 December 2026.** Live app: [this-or-that-fawn-rho.vercel.app](https://this-or-that-fawn-rho.vercel.app) · Code and QA suite: [github.com/TheApeAcademy/this-or-that-](https://github.com/TheApeAcademy/this-or-that-) (`qa/`) · Latest run: [qa-report-2026-12-23.md](qa-report-2026-12-23.md)

**Result:** 123 of 124 checks passed. The run tests the code at commit `a78f0e3`, which includes fixes not yet released to the live app. The one failure is low-contrast text (WCAG colour contrast), logged to fix.

## 1. Why a voting app needs this
This or That is a voting app where every vote builds a "Preference DNA" profile, and the business sells aggregated preference data. If a user can stuff votes or promote themselves, the numbers are worthless. So the QA question was: can a hostile user change numbers or permissions they shouldn't?

## 2. The approach: a backend that can be attacked safely
I directed the build of an automated QA team. AI coding agents wrote and ran the code; I set the goals, challenged the results and approved the releases.

`npm run qa` builds a throwaway copy of the backend: real PostgreSQL with all 135 migrations and the real row-level security rules, real PostgREST, stand-ins for Auth, Storage and Edge Functions, and made-up users. Four agents then attack it. None of it can touch production or real people.

| Agent | What it does | Checks in the latest run |
|---|---|---|
| api | Attacks the API as a hostile user: self-promotion, impersonation, private data, fake votes | 28 |
| integrity | Races and floods: 20 taps at once, bulk inserts, do totals still add up | 7 |
| security | Committed secrets, tables without row security, unsafe functions, vulnerable packages, headers, redirects | 9 |
| ui | 25 pages at 3 screen sizes (phone, tablet, laptop): errors, sideways scroll, broken images, axe-core accessibility, plus a real vote | 79 |

The run exits with code 1 if anything critical or high fails, so it can block a merge.

## 3. Three findings in detail

**Any signed-in user could make themselves an admin.** Reading the access rules showed that a user could update their own `is_admin`, `is_pro` and suspension flags. I confirmed it on the live database read-only, without changing anything. Fixed and live before public launch. The api agent now checks every protected profile field on every run.

**Big images skipped the safety check.** Code review showed that uploads between 6 and 8 MB went around the image moderation step, so a harmful image just under the size limit could be published unchecked. Fixed and live.

**Every test passed, and the photos were still broken.** After a release, poll photos failed on the live site: the image host's free allowance had run out. The automated run couldn't see it, because the test copy uses stand-in photos. Fixed and live, and "open a real poll after every release" is now a step in the QA guide. The lesson: green tests describe the test environment, not production.

## 4. All findings

| Finding | Found by | Status |
|---|---|---|
| Users could give themselves admin, Pro, or lift their own suspension | Access-rule review, confirmed read-only on live | Fixed and live |
| Images between 6 and 8 MB skipped the image safety check | Code review | Fixed and live |
| Published security holes in Next.js and other packages | security agent | Fixed and live |
| The database test suite had been failing since migration 0114 | Running it | Fixed |
| Shared rank links sent signed-out people to a login page | UI review | Fixed and live |
| Poll photos broken on the live site (image host allowance used up) | Manual check after release | Fixed and live |
| Low-contrast text on 4 pages | ui agent (axe-core) | Open |
| 7 further data-protection and vote-integrity findings | api and integrity agents, code review | Fixes written and tested, pending release. Details are withheld until they are live. |

## 5. What was not tested
Real sign-up emails, payments, passkeys, push notifications, 3D avatars, the content filter on a genuinely bad image, physical phones, Safari, heavy traffic, most full user journeys (posting, commenting, groups, Duo), and usability with real people. These need live services or real users, and are listed so nobody mistakes this for complete QA.

**Tools:** Playwright, axe-core, Node.js, PostgreSQL row-level security, PostgREST, Supabase, Next.js, SQL tests, Claude Code agents.
