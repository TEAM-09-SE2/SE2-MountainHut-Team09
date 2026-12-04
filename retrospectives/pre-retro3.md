# PRE-RETROSPECTIVE Sprint 3 (Team 09)

Data collected before the sprint 3 retrospective, to prepare the [quality measures](#quality-measures) and the [assessment](#points-for-the-assessment). The process measures that come from the task board (points, hours, tasks per member) are left to fill in, in the same format as the [sprint 2 retrospective](RetrospectiveSprint2.md).

- **Date:** 4 December 2026
- **Revision:** local `dev` at `cc8e7b5`, which contains everything on `origin/dev` up to `9327854` (MH-09, MH-10, MH-11, MH-20) plus the MH-11 review (`mh11/fix/review`). The application code is the same as `17465db`, where the checks ran; the later commits change only documentation.
- **Environment:** Windows, Node.js 22.14.0, npm 10.9.2, PostgreSQL 17 in Docker, SonarQube Community 26.12 in Docker, headless Chrome through Playwright.

## Contents

- [Process measures (to fill in)](#process-measures-to-fill-in)
- [Quality measures](#quality-measures)
  - [Automated tests](#automated-tests)
  - [Coverage](#coverage)
  - [Static analysis (SonarQube)](#static-analysis-sonarqube)
  - [Continuous integration](#continuous-integration)
  - [Browser check](#browser-check)
- [Review findings](#review-findings)
- [Pull request process](#pull-request-process)
- [Open issues](#open-issues)
- [Points for the assessment](#points-for-the-assessment)
- [How to reproduce](#how-to-reproduce)

## Process measures (to fill in)

Fill in from the task board before the retrospective.

- Number of stories committed vs done: _ vs _
- Total points committed vs done: _ vs _
- Nr of hours planned vs spent (as a team): _ vs _

| Story | # Tasks | Points | Hours est. | Hours actual |
| --- | --- | --- | --- | --- |
| _#0 Uncategorized Tasks_ | | - | | |
| _#9 Repeat a weekly schedule (MH-09)_ | | | | |
| _#10 Define menus (MH-10)_ | | | | |
| _#11 View meal details (MH-11)_ | | | | |
| _#20 Register a hike (MH-20)_ | | | | |
| _TOTAL_ | | | | |

Status of the sprint 3 stories on `dev`:

| Story | Status on `dev` | Story guide |
| --- | --- | --- |
| MH-09 Repeat a weekly schedule | Implemented and merged (#69, documentation #75) | [MH-09](../documentation/stories_detail/MH-09-repeat-a-weekly-schedule.md) |
| MH-10 Define menus | Implemented and merged (#60) | [MH-10](../documentation/stories_detail/MH-10-define-menus.md) |
| MH-11 View meal details | Implemented and merged (#72); frontend tests (#74) and review fixes in `mh11/fix/review`, not pushed yet | [MH-11](../documentation/stories_detail/MH-11-view-meal-details.md) |
| MH-20 Register a hike | Implemented and merged (#71) | [MH-20](../documentation/stories_detail/MH-20-register-a-hike.md) |

## Quality measures

### Automated tests

All suites pass: **1,307 tests, 0 failures, 0 skipped**.

| Suite | Unit | Integration | End-to-end | Total | Result |
| --- | --- | --- | --- | --- | --- |
| Backend (`node:test`, isolated PostgreSQL schema) | 506 | 265 | 86 | **857** | All passed |
| Frontend (Vitest, jsdom) | 346 | 104 | - | **450** (64 files) | All passed |
| **Total** | **852** | **369** | **86** | **1,307** | |

Compared with sprint 2, which had 539 unit tests (235 frontend and 304 backend), the number of unit tests grew by **+313 (+58%)**.

Tests in the dedicated test files of each sprint 3 story:

| Story | Backend | Frontend | Notes |
| --- | --- | --- | --- |
| MH-09 | 40 integration and end-to-end (`copyWeek_test.js`) | 26 | More unit tests are in the shared `slot.*` unit files |
| MH-10 | 158 (`menu*_test.js`) | 53 | |
| MH-11 | 5 (MH-11 suites inside the `slot` test files) | 41 (30 unit, 11 integration) | The frontend tests were on `mh11/feat/main` only and are now on `dev` |
| MH-20 | 59 (`hike*_test.js`) | 47 | |

Run times: the full backend suite runs in a few minutes with `--test-concurrency=1`; the frontend suite with coverage takes about 167 s with two workers.

### Coverage

Coverage of all the automated suites together (unit, integration and end-to-end), not of the unit tests alone as in the sprint 2 retrospective.

| Part | Lines | Branches | Functions | Statements |
| --- | --- | --- | --- | --- |
| Backend (`src/**`) | **97.78%** | 94.66% | 96.90% | - |
| Frontend (`src/**`) | **92.00%** | 86.50% | 90.28% | 90.80% |
| Whole project (SonarQube) | 95.4% | 89.1% | - | 93.5% overall |

New sprint 3 code: `MealDetails.jsx` (MH-11) is at 100% on every metric; SonarCloud measured **93.9% coverage on new code** for the MH-09 pull request (#69).

Files with the lowest line coverage:

| Part | File | Lines covered | Uncovered lines |
| --- | --- | --- | --- |
| Backend | `src/services/availability.service.js` | 63.9% | 26 |
| Backend | `src/controllers/availability.controllers.js` | 76.2% | 10 |
| Backend | `src/app.js` | 83.7% | 8 |
| Frontend | `src/api/slotsApi.mock.js` (development mock) | 9.0% | 61 |
| Frontend | `src/components/common/Navbar.jsx` | 51.5% | 16 |
| Frontend | `src/pages/StaffHome.jsx` | 55.6% | 4 |
| Frontend | `src/components/common/ModalDialog.jsx` | 69.8% | 16 |

The availability files (MH-04) and the shared Navbar are the best places to add tests.

### Static analysis (SonarQube)

A local SonarQube Community scan used the repository's `sonar-project.properties` and the coverage reports of both suites. It applies the same exclusions as the SonarCloud workflow.

| Metric | First scan (before the review) | Final scan |
| --- | --- | --- |
| Quality gate | Passed | **Passed** |
| Bugs | 14 | **0** |
| Code smells | 0 | **0** |
| Vulnerabilities | 29 | 29 (all false positives, see below) |
| Security hotspots | 0 | 0 |
| Coverage | 93.2% | **93.5%** |
| Duplicated lines | 0.2% | 0.2% (7 blocks) |
| Technical debt | 0 min | 0 min |
| Reliability / Security / Maintainability rating | C / C / A | **A** / C / **A** |

Size of the analysed code: 38,352 lines of code in 280 files, 4,355 functions, cyclomatic complexity 6,679, cognitive complexity 2,274, comment density 4.4%.

**The 14 bugs (rule S9383, promise not handled)** were all fixed by marking the promise as intentionally ignored with `void`, the convention the team adopted in `478ed46`:

- 8 in the MH-11 backend tests (`describe` and `it` calls in the `slot` test files)
- 6 in the frontend: `LoginPage`, `ChangePasswordPage` (`navigate`), `MyBookings`, `StaffBookings`, `StaffEmployees` (data loading in effects and after a save)

**The 29 vulnerabilities (rule S2068, hard-coded password)** are all in backend test files, in 12 files about employee accounts and passwords (for example 9 in `employee.services_test.js`). They are the fixed passwords of test accounts, not real credentials. Marking them as "Safe" or "False positive" in SonarCloud would raise the security rating from C to A.

### Continuous integration

The "Tests and SonarCloud" workflow passed on every push to `dev` in the sprint, including the merges of #72 (MH-11), #69 (MH-09) and #75 (MH-09 documentation). SonarCloud on the free plan does not expose branch data through its API, so the local scan above is the detailed view.

### Browser check

The MH-11 page was checked in headless Chrome against Vite, Express and PostgreSQL with the development seed. All 11 checks passed:

| Check | Result |
| --- | --- |
| "Meals & menus" in the navbar opens `/meals` | Passed |
| A day with three slots lists them in time order, in hut time | Passed |
| A menu shows its bold text and lists as formatted text | Passed |
| A slot without a menu says "Menu not available yet" | Passed |
| The legend uses the "few seats" threshold | Passed |
| "Check availability & book" opens the availability check with the date and time filled in | Passed |
| A slot starting in less than 2 hours shows "Booking closed" | Passed |
| A day without slots shows the empty-day message | Passed |
| An invalid date in the URL falls back to today | Passed |
| No horizontal overflow at a 375 px viewport | Passed |
| No unexpected failed requests | Passed; the only `401` answers come from `GET /api/v1/auth/me` for a visitor who is not logged in |

## Review findings

### MH-11 (View meal details)

The feature works and is well built: public `menu` in `GET /api/v1/slots`, the `/meals` page with every state (loading, error with retry, empty day, slots with and without a menu), menus rendered without HTML, the day kept in the URL, and late answers ignored. The review found and fixed:

| Finding | Fix |
| --- | --- |
| The MH-11 frontend tests (#74) were merged into `mh11/feat/main` after MH-11 had reached `dev`, so `MealDetails.jsx` (485 lines) had no tests on `dev` | Brought the two test files to `dev` (41 tests, 100% coverage of the page) |
| The documentation still described MH-11 as "not implemented" in four places | Updated, and added the MH-11 story guide |
| The page said "Menu not yet available", while MH-10, the API documentation and the prototype say "Menu not available yet" | Aligned the page and its tests |
| The legend hard-coded "5 or fewer seats" instead of using `FEW_SEATS_THRESHOLD` | Uses the constant |
| 14 unhandled promises reported by SonarQube | Fixed with `void` |

### MH-09 (Repeat a weekly schedule, #69)

The code was of good quality: one transaction with a consistent lock order, set-based copy, daylight saving handled, solid validation, tests at every level. At review time the branch had **8 files in conflict** with `dev`, because MH-10 had added code in the same places (slot routes, controllers, service, repository, tests, `StaffHome`, `database.md`). The conflicts were resolved before the merge.

### Documentation audit

- Translated the 7 Italian design flows (MH-05, MH-06, MH-07, MH-09, MH-10, MH-11, MH-20) into English.
- Removed outdated statements: MH-09 and MH-11 "planned" or "not implemented", design flows described as "proposals" after their implementation, API URLs "defined in each client module" (they now come from `VITE_API_ORIGIN`).
- Added the MH-09 and MH-11 sections to the backend guide and the `/meals` and "Copy a week" pages to the frontend guide.
- Checked automatically: all **356 links and anchors** in the Markdown files resolve, and `api.md` documents all **26 backend routes**.

## Pull request process

Pull requests merged from 26 November to 4 December 2026, from the GitHub history:

| Measure | Value |
| --- | --- |
| Pull requests merged | 33 |
| With at least one GitHub review | 19 (58%) |
| Merged by their own author | 21 (64%) |
| Merged less than 5 minutes after being opened | 12 (36%) |
| Merged into `dev` | 13, of which 10 with a review |

Observations:

- `dev` and `main` have no branch protection, so a pull request can be merged without an approval or a green CI.
- Story branches that touch the same files (`slot.*`, `StaffHome.jsx`, `database.md`) conflicted when they reached `dev` (MH-09 with MH-10, and later MH-09 with MH-11).
- A test pull request (#74) was merged into the story branch after the story branch had already been merged into `dev`, so its tests never reached `dev`.

## Open issues

| Issue | Impact | Suggested action |
| --- | --- | --- |
| `npm run lint` fails: ESLint 10 is not a dependency and there is no `eslint.config.js` | No lint in the frontend; Sonar is the only static check | Add ESLint with a flat config, or remove the script |
| 29 S2068 findings on test passwords | Security rating C on SonarQube | Mark them as safe in SonarCloud |
| Some copy-week frontend tests (`SlotCapacityCopyWeek`, `CopyWeek` integration) run close to the 5 s Vitest timeout | They timed out once in a full run under load | Raise their timeout or lighten the setup |
| The MH-09 target-week preview makes 2 requests per day (up to 168 for 12 weeks) | Slow preview for long copies | A single endpoint for a range of days |
| The staff Menus page (MH-10) still reads each slot's menu with a separate request | One request per slot | Use the `menu` that MH-11 now returns in the public slot list |
| `index.html` declares no favicon | A `404` for `favicon.ico` in the browser console | Add a favicon |
| Low coverage of the availability service (63.9%) | MH-04 logic less protected by tests | Add unit tests |

## Points for the assessment

What went well:

- All four sprint 3 stories are implemented, and every automated suite passes (1,307 tests).
- High coverage (backend 97.8% of lines, frontend 92%), no bugs and no code smells in SonarQube after the review, quality gate passed.
- The concurrency rules of the new features (advisory lock, slot row locks in `id` order) are documented and tested.

What to improve, with possible goals for the next sprint:

1. **Protect `dev` and `main`:** require one approval and a green CI before merging, so that reviews are not skipped.
2. **Merge order of story branches:** merge the test branches into the story branch before the story branch goes to `dev`, and merge `dev` into the story branch before opening its final pull request, to find conflicts early.
3. **Keep the documentation updated in the same pull request as the code,** so that the guides never describe an implemented story as "planned".
4. **Fix the frontend lint** and mark the Sonar false positives, so that the static checks are clean and meaningful.

## How to reproduce

| Directory | Command |
| --- | --- |
| `App/frontend` | `npm.cmd run test:coverage -- --maxWorkers=2`, then `npm.cmd run build` |
| `App/backend` | `npm.cmd run test:isolated -- --test-concurrency=1 --test-timeout=30000 --test-reporter=spec 'tests/**/*_test.js'` (add `--experimental-test-coverage --test-coverage-include='src/**'` for coverage) |
| Repository root | SonarQube Community in Docker, then `sonar-scanner` with `sonar-project.properties` and `-Dsonar.javascript.lcov.reportPaths=App/backend/coverage/lcov.info,App/frontend/coverage/lcov.info` (with the `SF:` paths made relative to the repository root, as in the CI workflow) |

The detailed MH-11 validation is also recorded in the [testing guide](../documentation/testing.md#latest-validation).
