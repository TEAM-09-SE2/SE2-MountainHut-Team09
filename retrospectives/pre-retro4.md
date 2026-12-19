# PRE-RETROSPECTIVE Sprint 4 (Team 09)

Data collected before the sprint 4 retrospective, to prepare the [quality measures](#quality-measures) and the [assessment](#points-for-the-assessment), and to compare sprint 4 with the [sprint 1](RetrospectiveSprint1.md), [sprint 2](RetrospectiveSprint2.md) and [sprint 3](RetrospectiveSprint3.md) retrospectives. The process measures that come from the task board (points, hours, tasks per member) are left to fill in, in the same format as the sprint 3 retrospective.

- **Date:** 16 December 2026
- **Revision:** `dev` at `4853e90`. It contains the five sprint 4 stories (MH-12, MH-21, MH-22, MH-23, MH-24), the documentation update `bea2dc1`, and the test fixes `2d56ccc`. The application code is the same as `2d56ccc`, where the checks ran.
- **Environment:** Windows, Node.js 22.14.0, npm 10.9.2, local PostgreSQL 17.2. GitHub and SonarCloud data were read through their APIs on the same day.
- **Period covered:** from 7 December 2026, the day after the sprint 3 retrospective, to 16 December 2026. Pull requests #78 to #108.
- **Times:** the times of pull requests and commits are in UTC, as GitHub reports them (Italian time is UTC + 1).

## Contents

- [Sprint 4 at a glance](#sprint-4-at-a-glance)
- [Process measures (to fill in)](#process-measures-to-fill-in)
  - [Trend of the process measures](#trend-of-the-process-measures)
- [Stories delivered](#stories-delivered)
- [Quality measures](#quality-measures)
  - [Automated tests](#automated-tests)
  - [Tests per story](#tests-per-story)
  - [Coverage](#coverage)
  - [Static analysis (SonarCloud)](#static-analysis-sonarcloud)
  - [Technical debt](#technical-debt)
  - [Continuous integration](#continuous-integration)
  - [Build and lint](#build-and-lint)
- [Integration findings](#integration-findings)
- [Pull request process](#pull-request-process)
- [Work volume](#work-volume)
- [Product Owner clarifications](#product-owner-clarifications)
- [Goals of the sprint 3 retrospective](#goals-of-the-sprint-3-retrospective)
- [Suggestions of the sprint 3 pre-retrospective](#suggestions-of-the-sprint-3-pre-retrospective)
- [Open issues](#open-issues)
- [Points for the assessment](#points-for-the-assessment)
- [How to reproduce](#how-to-reproduce)

## Sprint 4 at a glance

| Measure | Value |
| --- | --- |
| Stories implemented and merged into `dev` | **5 of 5** (MH-12, MH-21, MH-22, MH-23, MH-24); every previous sprint had 4 |
| Business value delivered | 932 + 931 + 930 + 928 + 925 = **4,646**: the five stories with the highest business value that were still open after sprint 3 |
| Automated tests | **1,984**, all passing (1,191 backend + 793 frontend); **+677 (+51.8%)** since sprint 3 |
| Coverage of all suites | Backend **98.28%** of lines, frontend **94.17%** of lines |
| SonarCloud | Quality gate passed; 0 bugs, 0 vulnerabilities, 0 code smells on `main` and on all 20 analysed sub-PRs |
| Pull requests merged | 31 (#78 to #108) |
| Code changed on `dev` | 163 files, +19,655 / −346 lines |

## Process measures (to fill in)

Fill in from the task board before the retrospective.

- Number of stories committed vs done: 5 vs 5 _(check against the board)_
- Total points committed vs done: _ vs _
- Nr of hours planned vs spent (as a team): _ vs _

**Remember** a story is done ONLY if it fits the Definition of Done:

- Unit Tests passing
- Code review completed
- Code present on VCS
- End-to-End tests performed

| Story | # Tasks | Points | Hours est. | Hours actual |
| --- | --- | --- | --- | --- |
| _#0 Uncategorized Tasks_ | | - | | |
| _#12 Monitor occupancy (MH-12)_ | | | | |
| _#21 View active hikes (MH-21)_ | | | | |
| _#22 Confirm safe arrival (MH-22)_ | | | | |
| _#23 Register party members (MH-23)_ | | | | |
| _#24 Identify overdue hikers (MH-24)_ | | | | |
| _TOTAL_ | | | | |

- Hours per task per person (average, standard deviation)

| Member | # Tasks | Total spent | Avg per task (estimated) | Avg per task (spent) | Std dev (estimated) | Std dev (spent) |
| --- | --- | --- | --- | --- | --- | --- |
| Beatrice Marana | | | | | | |
| Davide Maugeri | | | | | | |
| Elvin Sadikhov | | | | | | |
| Roki Rrotani | | | | | | |
| Stefano Arca | | | | | | |

- Total task estimation error ratio: sum of total hours estimation / sum of total hours spent − 1: _

Hours to collect for the quality measures (from the board): unit testing, integration testing, E2E testing, code review, and technical debt (the two 30-minute SonarCloud checks of each story, see [Technical debt](#technical-debt)).

### Trend of the process measures

| Sprint | Stories committed vs done | Points committed vs done | Hours planned vs spent | Estimation error | Tasks |
| --- | --- | --- | --- | --- | --- |
| 1 | 4 vs 4 | 36 vs 36 | 80h vs 82h 50m | −3.4% | 77 |
| 2 | 4 vs 4 | 19 vs 19 | 80h vs 79h 55m | +0.1% | 69 |
| 3 | 4 vs 4 | 29 vs 29 | 80h vs 81h 37m | −1.98% | 68 |
| 4 | 5 vs 5 | _ | _ | _ | _ |

Sprint 4 is the first sprint with five stories. With the same team capacity as the previous sprints (80h), the hours per story are lower, so the comparison of the estimation error with sprints 1 to 3 is useful.

## Stories delivered

Each story followed the branch model of sprint 3: backend, frontend, backend tests and frontend tests on separate sub-branches merged into `mhXX/feat/main`, then one story PR into `dev`. Two shared pull requests prepared the sprint: the API and database design of the five stories (#78, Beatrice Marana, reviewed by Davide Maugeri) and the design screens and flows (#79, Roki Rrotani).

| Story | Business value | Backend | Frontend | Backend tests | Frontend tests | Documentation | Story PR into `dev` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MH-21 View active hikes | 932 | #82 Davide Maugeri | #85 Beatrice Marana | #84 Beatrice Marana | #94 Davide Maugeri | guide added at integration (`bea2dc1`) | #95, merged 16 Dec 20:30 |
| MH-22 Confirm safe arrival | 931 | #83 Elvin Sadikhov | #86 and #90 Stefano Arca | #92 Stefano Arca | #88 Elvin Sadikhov | guide added at integration (`bea2dc1`) | #101, merged 15 Dec 15:44 |
| MH-12 Monitor occupancy | 930 | #80 Roki Rrotani | #93 Davide Maugeri | #91 Davide Maugeri | #99 Roki Rrotani | #108 Stefano Arca | #100, merged 16 Dec 11:20 |
| MH-24 Identify overdue hikers | 928 | #96 Beatrice Marana | #98 Elvin Sadikhov | #97 Elvin Sadikhov | #104 Beatrice Marana | #107 Stefano Arca | #105, merged 16 Dec 14:43 |
| MH-23 Register party members | 925 | #81 Stefano Arca | #89 Elvin Sadikhov | #87 Elvin Sadikhov | #102 Stefano Arca | #106 Beatrice Marana | #103, merged 16 Dec 11:37 |

Size of each story PR (all changes the story brought into `dev`, tests and documentation included):

| Story | Files | Lines added | Lines removed | Sub-PRs |
| --- | --- | --- | --- | --- |
| MH-12 | 38 | 2,795 | 19 | 6 |
| MH-21 | 31 | 2,406 | 42 | 5 |
| MH-22 | 26 | 2,162 | 66 | 6 |
| MH-23 | 45 | 4,612 | 85 | 6 |
| MH-24 | 36 | 5,187 | 4 | 6 |

What each story delivers is described in its guide: [MH-12](../documentation/stories_detail/MH-12-monitor-occupancy.md), [MH-21](../documentation/stories_detail/MH-21-view-active-hikes.md), [MH-22](../documentation/stories_detail/MH-22-confirm-safe-arrival.md), [MH-23](../documentation/stories_detail/MH-23-register-party-members.md), [MH-24](../documentation/stories_detail/MH-24-identify-overdue-hikers.md). In short:

- **MH-12:** staff occupancy page with week and day views, booked and free seats by slot and table, and a daily total, read from one snapshot of the `slot_table_free` view.
- **MH-21:** staff page of the hikers who are out, earliest expected return first, with in progress, late and missing badges, the phone and the party size, refreshed every minute and on demand.
- **MH-22:** hikers mark a hike as completed when back, or cancel it before the departure; every hike has a status computed in SQL; a late hike reminds the hiker to mark it.
- **MH-23:** optional party size and known members when registering a hike, changeable from My hikes until the departure.
- **MH-24:** a job inside the API server creates a missing alert 2 to 6 hours after the expected return (one per hour) and a return alert when a missing hiker completes the hike; staff see pop-ups, wardens receive emails, and failed emails are retried every minute.

The hike stories depend on each other (MH-22 adds the status that MH-21 and MH-24 use, MH-23 adds the party to MH-21 and MH-24, MH-24 links to the MH-21 page), so most of them changed the same files: `hike.repository.js`, `hike.service.js`, `hikeFormat.js`, `hikeApi.js`, `MyHikes.jsx`, `Navbar.jsx`, `StaffHome.jsx`, and the hike test files.

## Quality measures

### Automated tests

All suites pass: **1,984 tests, 0 failures, 0 skipped**, after the two test fixes described in [Integration findings](#integration-findings).

| Suite | Unit | Integration | End-to-end | Total | Result |
| --- | --- | --- | --- | --- | --- |
| Backend (`node:test`, isolated PostgreSQL schema) | 663 | 395 | 133 | **1,191** | All passed |
| Frontend (Vitest, jsdom) | 621 (73 files) | 172 (24 files) | - | **793** (97 files) | All passed |
| **Total** | **1,284** | **567** | **133** | **1,984** | |

Trend across the sprints (numbers from the previous retrospectives; sprints 1 and 2 reported the unit tests only):

| Sprint | Unit tests | Integration tests | End-to-end tests | Total |
| --- | --- | --- | --- | --- |
| 1 | 109 (72 backend + 37 frontend) | - | - | - |
| 2 | 539 (304 backend + 235 frontend) | - | - | - |
| 3 | 852 (506 backend + 346 frontend) | 369 (265 backend + 104 frontend) | 86 | 1,307 |
| 4 | **1,284** (663 backend + 621 frontend) | **567** (395 backend + 172 frontend) | **133** | **1,984** |
| Change 3 → 4 | +432 (+50.7%) | +198 (+53.7%) | +47 (+54.7%) | **+677 (+51.8%)** |

Run times on this machine: backend about 109 s for the whole suite with `--test-concurrency=1`; frontend about 198 s with coverage and two workers.

### Tests per story

Test cases declared (`it(` and `test(` calls) that each story added, counted on the diff of its story PR. The backend sums match exactly the growth of the backend suite since sprint 3 (+157 unit, +130 integration, +47 end-to-end). The frontend runs 343 more tests than in sprint 3: the difference from the 285 below comes from parametrised tests (`it.each`), which run once per case.

| Story | Backend unit | Backend integration | Backend end-to-end | Frontend unit | Frontend integration | Total |
| --- | --- | --- | --- | --- | --- | --- |
| MH-12 | 21 | 22 | 13 | 11 | 5 | 72 |
| MH-21 | 8 | 11 | 6 | 58 | 32 | 115 |
| MH-22 | 9 | 13 | 3 | 38 | 5 | 68 |
| MH-23 | 48 | 44 | 15 | 37 | 8 | 152 |
| MH-24 | 71 | 40 | 10 | 77 | 14 | 212 |
| **Total** | **157** | **130** | **47** | **221** | **64** | **619** |

Notes:

- MH-24 has the most tests: the job, the emails, the alert rules and the pop-up queue are tested separately, including the retry of a failed email and a run skipped while another one holds the job lock.
- MH-22 has few backend tests in its own files because it extends the MH-20 hike files; its concurrency case (two completions at the same time) is in the hike integration tests.
- MH-12 has 5 frontend integration tests, the fewest: these are the three tests fixed in this sprint plus two others (see [Integration findings](#integration-findings)).

### Coverage

Coverage of all the automated suites together (unit, integration and end-to-end):

| Part | Lines | Branches | Functions | Statements |
| --- | --- | --- | --- | --- |
| Backend (`src/**`) | **98.28%** | 95.62% | 97.54% | - |
| Frontend (`src/**`) | **94.17%** | 88.92% | 92.77% | 93.06% |

Coverage of the unit tests alone, as reported in the previous retrospectives:

| Sprint | Backend lines | Backend branches | Backend functions | Frontend lines | Frontend branches | Frontend functions |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 75.9% | 88.2% | 67.6% | 63.1% | 61.5% | 62.7% |
| 2 | 85.5% | 94.8% | 80.7% | 90.1% | 83.2% | 87.3% |
| 3 | 90.0% | 95.1% | 86.7% | 74.3% | 71.1% | 70.1% |
| 4 | **92.19%** | **95.94%** | **89.55%** | **77.69%** | **73.59%** | **71.2%** |

All suites together, sprint 3 → sprint 4: backend lines 97.78% → 98.28%, frontend lines 92.00% → 94.17%.

The new sprint 4 code is almost fully covered:

| Part | Files | Coverage (lines) |
| --- | --- | --- |
| Backend | `occupancy.*`, `hikeAlert.*`, `hikeAlertJob.js`, `hikeAlertEmails.jsx`, `hikeRules.js`, `hike.controller.js`, `hike.repository.js` | 100% |
| Backend | `hike.service.js` | 99.48% |
| Frontend | `components/alerts/`, `StaffActiveHikes.jsx`, `occupancyApi.js`, `partyFormat.js`, `PartyEditor.jsx`, `HikeDetails.jsx`, `useOccupancy.js` | 100% |
| Frontend | `components/hike/` | 99.39% |
| Frontend | `useHikeAlerts.js`, `MyHikes.jsx`, `hikeFormat.js`, `RegisterHike.jsx` | 97.0% to 98.6% |
| Frontend | `StaffOccupancy.jsx` | 89.74% |

Files with the lowest line coverage:

| Part | File | Lines covered | Note |
| --- | --- | --- | --- |
| Backend | `src/services/availability.service.js` | 63.89% | Same as in sprint 3 (MH-04) |
| Backend | `src/controllers/availability.controllers.js` | 76.19% | Same as in sprint 3 (MH-04) |
| Backend | `src/app.js` | 84.31% | Static file serving of the release image |
| Frontend | `src/api/slotsApi.mock.js` | 8.95% | Development mock |
| Frontend | `src/pages/StaffHome.jsx` | 63.63% | Gained the Active hikes and Occupancy cards |
| Frontend | `src/components/common/Navbar.jsx` | 72.72% | Now has up to eight staff links and a different breakpoint for staff (1280 px) |
| Frontend | `src/pages/Home.jsx` | 75% | |

### Static analysis (SonarCloud)

SonarCloud runs in the "Tests and SonarCloud" workflow. On the free plan its API gives data only for `main` and for the pull requests that it counts against `main`; the story PRs into `dev` (#95, #100, #101, #103, #105) have no readable data.

`main` (last analysis 6 December 2026, the merge of sprint 3; it will be analysed again when `dev` is merged into `main` at the end of sprint 4):

| Metric | Value |
| --- | --- |
| Quality gate | **Passed** |
| Bugs / Vulnerabilities / Code smells | **0 / 0 / 0** |
| Security hotspots | 0 |
| Reliability / Security / Maintainability rating | **A / A / A** |
| Coverage | 93.5% |
| Duplicated lines | 0.2% |
| Technical debt | 0 min |
| Lines of code | 38,789 |
| New code (since 16 November): coverage, duplications, hotspots reviewed | 94.3%, 0.2%, 100% |

Sprint 4 sub-PRs: SonarCloud analysed **20** of them (all the backend, frontend and test sub-PRs). **All 20** passed the quality gate with **0 new bugs, 0 new vulnerabilities, 0 new code smells and 0.0% duplicated new lines**. They added between 83 (#82) and 1,819 (#87) new lines each.

Compared with sprint 3: the sprint 3 pre-retrospective found 14 bugs (unhandled promises) and 29 vulnerabilities (test passwords, rule S2068) in a local scan before the review. In sprint 4 no new issue was introduced, and the vulnerabilities on `main` are 0, so the security rating is A.

### Technical debt

The [TD strategy](../TD_strategy.md) set this goal for the end of sprint 4: security rating at least **B** and reliability rating at least **B**. **Reached:** both are **A** on `main`, with no open issue.

How the per-story rules of the TD strategy were applied in sprint 4:

| Rule of the TD strategy | Applied |
| --- | --- |
| Each code sub-PR gets a SonarCloud check by its developer before review, with a `SonarCloud: OK` comment | The check result is clean on all 20 sub-PRs, but the comment is on **1 of 10** code sub-PRs (#80, which reports a SonarQube for IDE analysis) |
| The story PR gets a coverage check with a `Coverage: OK` comment | **0 of 5** story PRs have the comment; #100 (MH-12) reports the coverage of the frontend suite in its description |
| A sub-PR is merged only with a green check | Followed on the sub-PRs |
| The story PR is merged only with a green quality gate | Not verifiable on the story PRs into `dev` (free plan, see above); #107, #108 and #95 were merged while the workflow on `dev` was red |

The outcome (no new issue) matches the goal of the strategy, but its written steps were mostly skipped. The retrospective can decide whether to keep the comments or to replace them with a simpler rule, for example a required green check on `dev`.

TD hours to collect from the board: the two 30-minute SonarCloud tasks of each story (5 stories × 1h = 5h estimated) and any payback task.

### Continuous integration

The "Tests and SonarCloud" workflow on `dev`:

| Commit on `dev` | Result | Cause |
| --- | --- | --- |
| #79, #78, `83b485a`, `0c2cc2d` (8 to 11 Dec) | Passed | |
| #101 MH-22, #100 MH-12, #103 MH-23 (15 and 16 Dec) | Passed | |
| #105 MH-24 (16 Dec 14:43) | **Failed** | 3 MH-12 frontend tests broken by MH-24 (see [Integration findings](#integration-findings)) |
| #107, #108 (MH-24 and MH-12 documentation) | **Failed** | Same 3 tests |
| #95 MH-21, `bea2dc1`, `2d56ccc` (16 Dec evening) | **Failed** | Docker Hub refused the `postgres:17` image pull of the PostgreSQL service with `429 Too Many Requests`, so no step ran; a rerun of `2d56ccc` failed the same way |

`dev` was red from the MH-24 merge on, and three more pull requests were merged into it while it was red. The test failure is fixed in `2d56ccc` (all 793 frontend tests pass locally), but the workflow cannot confirm it until the Docker Hub limit is solved (see [Open issues](#open-issues)).

### Build and lint

| Check | Result |
| --- | --- |
| Frontend production build (`vite build`) | Passed; Vite warns that the main chunk is larger than 500 kB |
| Frontend lint | Unavailable, as in sprint 3: `npm run lint` finds no ESLint executable and there is no `eslint.config.js` |

## Integration findings

Problems found when the five stories met on `dev`, and how they were solved. None of them was visible on a single story branch.

| Finding | Where | Fix |
| --- | --- | --- |
| **MH-24 broke 3 MH-12 tests.** MH-24 makes every staff page call `GET /staff/hike-alerts` every minute. The MH-12 integration tests answered every `fetch` with occupancy data, in order, so the alert call received occupancy rows, the pop-up crashed and the page was unmounted. The tests failed on every run and turned the CI red. | `StaffOccupancy.test.jsx` | `2d56ccc`: the fake API answers the alerts with an empty list and passes every other request to the mock that the assertions check |
| **Unreliable MH-24 job tests.** The tests waited for the job for at most 200 event-loop turns, while each run renders the email with React Email. On Windows one or two of the six tests failed on some runs (three runs of the file: one failure each, a different test each time). | `service_and_job/hikeAlert_test.js` | `2d56ccc`: the wait has a 5-second time limit; the file passed 8 runs out of 8 |
| **17 merge conflicts** between MH-21 and `dev` (after MH-12, MH-22, MH-23 and MH-24), in the hike repository, service, frontend helpers, pages, navbar and tests | PR #95 | Resolved keeping both sides (`0047ec0`) |
| **"Cancelled on" broken after the merge.** The merge moved `const status = hikeStatus(hike)` into another component, so the code read `window.status` | `HikeDetails.jsx` | `2bf16ba` |
| **MH-21 Refresh stuck.** The review of #95 (15 Dec 13:48) found that the Refresh button stayed disabled if an automatic refresh overtook a manual one. The comment had no answer for about 31 hours. | `StaffActiveHikes.jsx` | `609281d`: each request cancels the pending one with an `AbortController`; regression test added |
| **Navbar overflow.** With Active hikes and Occupancy, staff have up to eight links, which did not fit at 1024 px (about 551 px needed, about 470 to 500 px available) | `Navbar.jsx` | `40af750`: staff links from 1280 px, menu button below |
| **Party members lost on completion** (MH-23 with MH-22): `POST /hikes/:id/complete` returned no party members, so they disappeared from the card | PR #103 review | Fixed before the merge (16 Dec 10:57) |
| **Backend `node_modules` damaged locally** (missing `.bin` and `@esbuild/win32-x64`, so `tsx` used another esbuild version) | Local environment | `npm ci` |
| **Documentation behind the code:** the root README still listed MH-21, MH-22 and MH-24 as "planned for sprint 4", the MH-21 and MH-22 guides did not exist, the architecture still had "seven tables", and the design README still called the sprint 4 flows "not implemented features" | 8 documents | `bea2dc1` and `4853e90` (also the official business values of MH-05, MH-11, MH-21 and MH-22, from the course repository) |

The review of MH-12 (#80) also found a performance issue before the merge: the count of confirmed bookings was a correlated subquery that ran once per table row. It was rewritten before the approval.

## Pull request process

Pull requests created from 7 to 16 December 2026 (#78 to #108), from the GitHub history. "Reviewed" means at least one review by a team member other than the author; Copilot reviews are counted separately.

| Measure | Sprint 3 | Sprint 4 |
| --- | --- | --- |
| Pull requests merged | 33 | **31** |
| With a review by another member | 19 (58%) | **13 (42%)** |
| With an approval | - | 8 (26%) |
| With "changes requested" | - | 6 (#78, #80, #82, #85, #95, #103) |
| With a Copilot review only | - | 4 (#84, #96, #104, #106) |
| Merged by their own author | 21 (64%) | **16 (52%)** |
| Merged less than 5 minutes after being opened | 12 (36%) | **7 (23%)** |
| Merged into `dev` | 13, of which 10 with a review | **9, of which 5 with a review** |
| Median time from opening to merge | - | 79 minutes |

Story PRs into `dev`:

| Story PR | Opened | Merged | Time open | Review |
| --- | --- | --- | --- | --- |
| #101 MH-22 | 15 Dec 14:24 | 15 Dec 15:44 | 1h 20m | None; merged by another member |
| #100 MH-12 | 15 Dec 13:44 | 16 Dec 11:20 | 21h 36m | Approved |
| #103 MH-23 | 15 Dec 15:59 | 16 Dec 11:37 | 19h 38m | Changes requested (party members bug), fixed, merged by the reviewer |
| #105 MH-24 | 16 Dec 09:34 | 16 Dec 14:43 | 5h 9m | Approved |
| #95 MH-21 | 15 Dec 10:35 | 16 Dec 20:30 | 33h 55m | Changes requested (Refresh bug), fixed and merged by the reviewer |

Observations:

- All five stories reached `dev` within **29 hours** (15 Dec 15:44 to 16 Dec 20:30), at the end of the sprint. The cross-story problems above appeared only then, when there was little time left to fix them.
- The test and documentation sub-PRs were all merged into their story branch **before** the story PR went to `dev` (in sprint 3, the MH-11 tests #74 never reached `dev`).
- Reviews requested changes 6 times and found real bugs (MH-23 party members, MH-21 Refresh, MH-12 query performance), so the reviews that happened were useful.
- `dev` and `main` still have no branch protection: a PR can be merged without an approval or a green CI, as happened with #101 (no review) and with #107, #108 and #95 (red CI).
- Reviewers per member (reviews on other members' PRs, Copilot excluded): Davide Maugeri 10, Stefano Arca 4, Beatrice Marana 3, Roki Rrotani 3, Elvin Sadikhov 2.
- PR authors: Stefano Arca 9, Beatrice Marana 7, Elvin Sadikhov 6, Davide Maugeri 5, Roki Rrotani 4.

## Work volume

Changes on `dev` from the end of sprint 3 (`be746e1`) to `2d56ccc`:

| Area | Files | Lines added | Lines removed |
| --- | --- | --- | --- |
| Backend source (`App/backend/src`) | 17 | 1,355 | 17 |
| Backend tests | 29 | 6,630 | 29 |
| Frontend source (`App/frontend/src`) | 42 | 3,544 | 84 |
| Frontend tests | 40 | 5,417 | 17 |
| Schema and seed (`App/docker`) | 3 | 552 | 130 |
| Documentation (`documentation/` and READMEs) | 16 | 1,050 | 68 |
| Design prototype | 16 | 1,107 | 1 |
| **Total** | **163** | **19,655** | **346** |

- About **2.5 lines of test code for each line of application code** (12,047 test lines, 4,899 source lines).
- The schema gained the `hike_party_member` and `hike_alert` tables and the `hike.completed_at` and `hike.party_size` columns: **11 tables and 1 view** in total.
- The API gained 5 endpoints: `GET /staff/occupancy`, `GET /staff/hikes/active`, `POST /hikes/:id/complete`, `PUT /hikes/:id/party`, `GET /staff/hike-alerts`, plus the alert job.
- Commits on `dev` since 7 December: 78 non-merge commits and 36 merge commits. Commits per author: beamarana 26, Davide Maugeri 16, Roki 13, Stefano Arca 12, Elvin Sadikhov 11. The number of commits depends on each member's habits, so it is not a measure of effort.

## Product Owner clarifications

Clarifications on the sprint 4 stories in the course repository (`SE2-Polito/AY26-27-Mountain-Hut`), all closed. The team used them in the API design (#78) and in the story guides.

| Issue | Story | Topic | Asked by |
| --- | --- | --- | --- |
| #53 | MH-21 | Activation and cancellation of planned hikes | Another team |
| #67 | MH-21 | Check-in function added to "View active hikes" | Another team |
| #52 | MH-24 | Sending notifications (pop-up and email) | Another team |
| #69 | MH-24 | Notification when a missing hiker completes the hike | **Beatrice Marana (our team)** |
| #68 | MH-12 | Meaning of "prepare accordingly" | Another team |
| #58, #70 | MH-23 | Which party member details are required | Other teams |
| #71 | MH-23 / MH-27 | Updating registered party members | Another team |

The MH-22 clarification (completing a hike before it starts means cancelling it) is in the story itself. The return alert of MH-24 comes from our question #69.

## Goals of the sprint 3 retrospective

| Goal | Measure and target | Result |
| --- | --- | --- |
| **Fewer but better scrum meetings:** fix the dates and times of 2 meetings at the sprint planning | Meetings fixed at planning and held as planned (date, time, all 5 members), days between them. Target: 2 of 2, at least 4 days apart | _To fill: dates planned, dates held, attendance_ |
| **Respect the internal deadlines:** an internal deadline for each story | Stories merged into `dev` by their deadline, and delay of the late ones. Target: all on time, or at most one no more than 2 days late | _To fill with the deadlines._ Merge dates into `dev`: MH-22 15 Dec; MH-12, MH-23, MH-24 and MH-21 16 Dec |

## Suggestions of the sprint 3 pre-retrospective

| Suggestion | Status in sprint 4 |
| --- | --- |
| Protect `dev` and `main` (one approval and a green CI) | **Not done.** No branch protection; 1 story PR merged without review, 3 PRs merged with a red CI |
| Merge the test branches into the story branch before the story PR goes to `dev`, and merge `dev` into the story branch before the final PR | **Done for the tests:** all 10 test sub-PRs reached `dev`. `dev` was merged into the story branch before the final merge for MH-12, MH-23 and MH-21 (MH-21 with 17 conflicts); MH-22 was the first story to reach `dev`, and MH-24 was merged without it |
| Update the documentation in the same PR as the code | **Partly:** MH-23 in its story PR (#106); MH-12 and MH-24 in separate PRs on the same day (#107, #108); MH-21 and MH-22 only at integration |
| Fix the frontend lint and mark the Sonar false positives | **Sonar done** (0 vulnerabilities, security A); **lint not done** |

## Open issues

| Issue | Impact | Suggested action |
| --- | --- | --- |
| The CI cannot pull `postgres:17` from Docker Hub (`429 Too Many Requests`) | The workflow fails before running any test, so it cannot confirm that `dev` is green again | Pull the image from a mirror without that limit (for example `public.ecr.aws/docker/library/postgres:17`), or log in to Docker Hub with a token stored as a secret |
| No branch protection on `dev` and `main` | Merges without review or with a red CI | Require one approval and the "Tests and SonarCloud" check |
| Frontend lint unavailable | No lint in the frontend | Add ESLint with a flat config, or remove the script |
| Main JavaScript chunk larger than 500 kB | Slower first load | Load the pages with `React.lazy` |
| Low coverage of `Navbar.jsx` (72.7%), `StaffHome.jsx` (63.6%) and the availability service (63.9%, unchanged since sprint 3) | The navbar changed a lot in this sprint (staff links, 1280 px breakpoint) | Add unit tests |
| SonarCloud gives no data for the story PRs into `dev` on the free plan | The coverage check of the TD strategy cannot be done from the API | Check the coverage locally (`npm run test:coverage`) and write it in the story PR, as #100 did |
| MH-25 (access emergency details, business value 910) is not implemented | MH-21 and the MH-24 email leave the emergency contact and the party members to MH-25 | Candidate for the next sprint, with MH-13 (920) and MH-14 (915), which have a higher business value |
| No browser walkthrough of the sprint 4 stories is recorded | The suites mock the browser APIs and the clock | Run the "What to try" scenario of the [README](../README.md#what-to-try) before the demo (Tom is a missing hiker in the test data) |

## Points for the assessment

What went well:

- **Five stories done, the most in any sprint**, with the highest remaining business value (4,646 in total).
- **1,984 automated tests, all passing** (+51.8%), and coverage up on both parts (backend 98.28%, frontend 94.17% of lines).
- **No new SonarCloud issue** in any of the 20 analysed sub-PRs; the TD goal for sprint 4 (security and reliability at least B) is reached with A.
- **Test sub-PRs reached `dev` before their stories,** which was a problem in sprint 3.
- **Reviews found real bugs** before the merge (MH-23 party members, MH-21 Refresh, MH-12 query).
- The API and database design of all five stories was written and reviewed at the start of the sprint (#78), so the dependent hike stories could be developed in parallel.

What to improve:

- **Late integration:** the five stories reached `dev` in the last 29 hours. The conflicts (17 on MH-21) and the cross-story bugs (MH-24 breaking the MH-12 tests) were found at the very end.
- **`dev` red for hours:** after the MH-24 merge the workflow failed, and three more PRs were merged without fixing it.
- **Reviews:** fewer PRs reviewed than in sprint 3 (42% vs 58%), one story PR merged without review, and one "changes requested" review without an answer for about 31 hours.
- **TD process:** the `SonarCloud: OK` and `Coverage: OK` comments were almost never written, even if the results were clean.
- **Documentation:** two story guides and several READMEs were updated only at integration.

Possible goals for the next sprint, with a measure and a target, as in the sprint 3 retrospective:

1. **Integrate earlier.** Each story PR is opened, after merging `dev` into the story branch and running both suites locally, by an internal deadline at least 3 days before the sprint review.
   - Measure: days between each story merge into `dev` and the sprint review.
   - Target: every story merged at least 2 days before the review.
2. **Keep `dev` green.** Protect `dev` with a required approval and a required green check (after fixing the Docker Hub pull), and fix a red `dev` before any other merge.
   - Measure: merges into `dev` with a red workflow, and story PRs merged without an approval.
   - Target: 0 and 0 (sprint 4: 3 and 1).
3. **Answer reviews quickly.** The author answers every review comment within 24 hours, with a fix or a reply.
   - Measure: time between a "changes requested" review and the author's answer.
   - Target: under 24 hours for all story PRs.
4. **Documentation in the story PR.** The story guide and the README rows are part of the story PR, checked by the reviewer.
   - Measure: story PRs merged into `dev` with their guide.
   - Target: all of them.

One thing to be proud of (proposal): five stories delivered together, with almost 2,000 automated tests passing and no new issue on SonarCloud.

## How to reproduce

| Directory | Command |
| --- | --- |
| `App/frontend` | `npx vitest run --coverage --maxWorkers=2`, then `npm run build`; unit tests only: `npx vitest run tests/unit --coverage --maxWorkers=2` |
| `App/backend` | `npm run test:isolated -- --test-concurrency=1 --test-timeout=30000 --experimental-test-coverage --test-coverage-include='src/**' 'tests/**/*_test.js'`; per level: replace the last argument with `'tests/unit/**/*_test.js'`, `'tests/integration/**/*_test.js'` or `'tests/e2e/**/*_test.js'` |
| Repository root | Pull requests: `gh pr list --state all --search "created:>=2026-12-05" --json number,author,reviews,mergedBy,createdAt,mergedAt`; CI: `gh run list --branch dev` |
| SonarCloud | `https://sonarcloud.io/api/measures/component?component=TEAM-09-SE2_SE2-MountainHut-Team09&metricKeys=bugs,vulnerabilities,code_smells,coverage` and `https://sonarcloud.io/api/project_pull_requests/list?project=TEAM-09-SE2_SE2-MountainHut-Team09` |

The detailed sprint 4 validation is also recorded in the [testing guide](../documentation/testing.md#latest-validation).
