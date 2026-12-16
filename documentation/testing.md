# Testing and validation

Commands below start at the repository root unless a working directory is shown. On Windows PowerShell, `npm.cmd` works when execution policy blocks `npm.ps1`.

## Latest validation

### Sprint 4 on `dev`

The sprint 4 stories (MH-12, MH-21, MH-22, MH-23 and MH-24) were checked together on **16 December 2026** on Windows with Node.js 22.14.0, npm 10.9.2, and local PostgreSQL 17.2. The source revision was `dev` at `bea2dc1` (all five stories merged) with the two test fixes described below, which are committed right after it.

| Check | Result |
| --- | --- |
| Frontend unit and integration tests | 793 passed in 97 files with `--maxWorkers=2`, with no failures |
| Frontend production build | Passed; Vite warns that the main chunk is larger than 500 kB |
| Backend unit, integration, and end-to-end tests | 1191 passed (663 unit, 395 integration, 133 end-to-end) in an isolated PostgreSQL schema, with no failures, cancellations or skips |
| Coverage | Frontend 94.17% of lines, 88.92% of branches, 92.77% of functions; backend 98.28% of lines, 95.62% of branches, 97.54% of functions (`src/**`) |
| Frontend lint | Unavailable. `npm.cmd run lint` could not find an ESLint executable, and the frontend has no ESLint configuration. |

Two test problems were found on `dev` after the merges and fixed in the tests; the application code did not change:

- **`StaffOccupancy.test.jsx` (MH-12):** three tests answered every `fetch` with occupancy data, in sequence. MH-24, merged after MH-12, makes every staff page also call `GET /api/v1/staff/hike-alerts` for the pop-ups, so that call received occupancy rows, the alert pop-up could not read `hike.hiker`, and the page was unmounted before the table appeared. The three tests failed on every run. The fake API now answers `GET /staff/hike-alerts` with an empty list, as the MH-21 tests do, and sends every other request to the mock the assertions check, so the tests still verify exactly the occupancy requests.
- **`hikeAlert_test.js` in `service_and_job` (MH-24):** the tests of the job timer waited for the job for at most 200 event-loop turns, while each run renders the email with React Email, which takes real time (the first render also loads the templates). On this machine one or two of the six tests failed on some runs. The wait now has a time limit of 5 seconds; that file passed in 8 runs out of 8.

The GitHub Actions workflow on `dev` failed from the MH-24 merge (#105) on: the merges of #105, #107 and #108 failed on the three `StaffOccupancy.test.jsx` tests above, and the runs of the MH-21 merge (#95) and of the documentation commit could not start their PostgreSQL service container, because Docker Hub refused the `postgres:17` image pull with `429 Too Many Requests`. The results above are from the local runs.

To reproduce the automated checks, run these commands after installing the dependencies with `npm.cmd ci`.

| Directory | Commands |
| --- | --- |
| `App/frontend` | `npx vitest run --coverage --maxWorkers=2`, then `npm.cmd run build` |
| `App/backend` | `npm.cmd run test:isolated -- --test-concurrency=1 --test-timeout=30000 --experimental-test-coverage --test-coverage-include='src/**' 'tests/**/*_test.js'` |

The tests of each sprint 4 story are listed in the **Verification** section of its guide: [MH-12](stories_detail/MH-12-monitor-occupancy.md), [MH-21](stories_detail/MH-21-view-active-hikes.md), [MH-22](stories_detail/MH-22-confirm-safe-arrival.md), [MH-23](stories_detail/MH-23-register-party-members.md) and [MH-24](stories_detail/MH-24-identify-overdue-hikers.md).

### MH-11

The MH-11 integration was checked on **4 December 2026** on Windows with Node.js 22.14.0, npm 10.9.2, and PostgreSQL 17 in Docker. The automated checks ran on `mh11/fix/review` at `17465db`, which merges `dev` at `9327854` (including MH-09) into the MH-11 review commit `b7d4bc3`. The browser check ran on `b7d4bc3`; the merge did not change the MH-11 page.

| Check | Result |
| --- | --- |
| Frontend unit and integration tests | 450 passed in 64 files with `--maxWorkers=2`; 41 of them are MH-11 tests |
| Frontend production build | Passed |
| Backend unit, integration, and end-to-end tests | 857 passed with zero failures or skips in an isolated PostgreSQL schema |
| Coverage | Frontend 92% of lines, with `MealDetails.jsx` at 100%; backend 97.78% of lines; 93.5% overall in SonarQube |
| Static analysis | A local SonarQube Community scan with `sonar-project.properties` and both coverage reports passed the quality gate with no bugs and no code smells. Its 29 remaining findings are the fixed passwords of test accounts in the backend tests. |
| MH-11 browser check | The scenario below passed in headless Chrome against Vite, Express, and PostgreSQL with the development seed |
| Frontend lint | Unavailable. ESLint 10 found no `eslint.config.js`. |

MH-11 browser scenario, as a visitor who is not logged in:

1. Open Meals & menus from the navbar on the home page.
2. Open a day with three slots. Check that they are in time order in hut time, that a menu shows its bold text and lists, and that a slot without a menu says "Menu not available yet".
3. Press "Check availability & book" on the first slot. Check that the availability check opens with the day and the start time filled in.
4. Open a day with a slot that starts in less than 2 hours and check that it shows "Booking closed". Open a day without slots and check the empty-day message.
5. Open `/meals?date=2026-02-30` and check that the page falls back to today.
6. Open the page at a 375 px viewport and check for horizontal overflow.

The only failed requests were the `401` answers of `GET /api/v1/auth/me` for a visitor who is not logged in.

### MH-20

The MH-20 integration was checked on **3 December 2026** on macOS with Node.js 24.16.0, npm 11.13.0, and local PostgreSQL 17.4. The source revision was `mh20/feat/main` at `bac2527`, which contains all of `dev` up to `a8ac0d5`.

| Check | Result |
| --- | --- |
| Frontend unit and integration tests | 330 passed in 48 files with `--maxWorkers=2` |
| Frontend production build | Passed |
| Backend unit, integration, and end-to-end tests | 549 passed with zero failures or skips in an isolated PostgreSQL schema; 55 of them are MH-20 tests |
| MH-20 browser check | The scenario below passed in headless Chrome against Vite, Express, and PostgreSQL with the development seed, with no browser errors |
| Frontend lint | Unavailable. ESLint 10 found no `eslint.config.js`. |

The MH-20 backend files have 99 to 100% line coverage in the MH-20 tests.

MH-20 browser scenario, as the seeded hiker who has a hike in progress:

1. Open My hikes from the navbar and check the in-progress and past hikes, latest departure first, with times in hut time.
2. Open Register a hike and press "Register hike" on the empty form. Check that the four required fields show an error and the focus is on the destination.
3. Use a proposed hike on the empty form, then another one. Check that the first fills the form and the second asks before replacing.
4. Enter a departure in the past and a return before it. Check both errors.
5. Enter times that overlap the hike in progress. Check that the page shows the overlap message and keeps the values.
6. Enter later times and register. Check the confirmation and the new hike at the top of My hikes.
7. Register a hike on a summer date. Check that the request sends `+02:00` and the confirmation shows the same hut time.
8. Open the page at a 375 px viewport and check for horizontal overflow. Sign in as an employee and check that `/my-hikes` redirects to the home page and the navbar has no My hikes link.

To reproduce the automated checks, run these commands after installing the dependencies.

| Directory | Commands |
| --- | --- |
| `App/frontend` | `npm run test:coverage -- --maxWorkers=2`, then `npm run build` |
| `App/backend` | `npm run test:isolated -- --test-concurrency=1 --test-timeout=30000 'tests/**/*_test.js'` |

### MH-10

The MH-10 integration was checked on **2 December 2026** on Windows with Node.js 22.14.0, npm 10.9.2, and local PostgreSQL 17. The source revision was `mh10/feat/main` at `c1a8d3c`.

| Check | Result |
| --- | --- |
| Frontend unit and integration tests | 314 passed in 42 files with `--maxWorkers=2` |
| Frontend production build | Passed after a clean dependency install |
| Backend unit, integration, and end-to-end tests | 674 passed with zero failures or skips in an isolated PostgreSQL schema |

The full backend run used `6236a17`. The follow-up on `c1a8d3c` passed 194 backend tests covering MH-10 and slot behavior after the test files adopted the `node:test` promise convention used on `dev`. The frontend source and tests were identical across those revisions.

The first frontend coverage run reached the 5-second timeout in an MH-05 party requirements test. The complete rerun with two workers passed. The MH-10 frontend tests exercise the real app and API client with mocked HTTP. The MH-10 backend end-to-end tests exercise Express with PostgreSQL.

To reproduce the validation, run the commands below from the indicated directories after installing the dependencies.

| Directory | Commands |
| --- | --- |
| `App/frontend` | `npm.cmd run test:coverage -- --maxWorkers=2`, then `npm.cmd run build` |
| `App/backend` | `npm.cmd run test:isolated -- --test-concurrency=1 --test-timeout=30000 'tests/**/*_test.js'` |

## Previous dev validation

These results are from **20 November 2026**, using `dev` commit `90779fa` on Windows with Node.js 22.14.0, npm 10.9.2 and local PostgreSQL 17.

| Check | Result |
| --- | --- |
| Frontend unit and integration tests | 292 passed in 38 files |
| Frontend production build | Passed |
| Backend unit, integration and end-to-end tests | 517 passed, zero failed or cancelled, using `--test-concurrency=1 --test-timeout=30000` |
| Chrome browser check | All 8 scenarios below passed against Vite, Express, PostgreSQL and Mailpit |
| Frontend lint | Unavailable. `npm.cmd run lint` could not find an ESLint executable. |

The browser check used Playwright driving Chrome with its own sessions. The preview ran on `http://localhost:5173`, the API on port `4000` and Mailpit on ports `1025` and `8025`. The preview used a separate PostgreSQL schema with the development seed. The backend suite used its own isolated schema. The run used the installed dependencies.

## Browser checks

Start a [local preview](../README.md#local-postgresql-no-docker) with a disposable database and the [Mailpit service](../README.md#emails-development-only). Use the real slot adapter and separate browser sessions for the warden, employee and hikers. Choose a meal date more than 48 hours away so the change action is available.

1. Sign in as a warden. Create a slot with three four-seat tables. Check that the slot list and public slot query both report 12 seats.
2. Create an employee and check that the account appears in the warden's list. Sign in with the temporary password, verify that protected operations require a password change, complete the change and verify that employee management still requires the warden role.
3. Register a hiker and sign in. In a signed-out session, check that the slot is available for two people and that the query leaves all 12 seats free.
4. Book for two as the hiker and add a dietary requirement marked as an allergy. Check that the staff list and confirmation email show the requirement and that capacity drops to 10.
5. Change the party size to three and verify the update email and nine remaining seats. Cancel as the hiker and confirm that the cancellation email arrives and all 12 seats are available again.
6. Book as staff for an existing hiker, a new full account and a temporary guest. Sign in as the new hiker, change the temporary password and open the booking with the same session. Open the staff bookings page and verify that it has no Cancel button, and that the booking cancelled by the hiker in step 5 shows the hiker as the person who cancelled it.
7. Request email recovery for the registered hiker. Use the link captured by Mailpit, verify that it works once, confirm that the prior password is rejected and sign in with the new password.
8. Open Home, Availability and Sign In at a 390 px viewport. Check for horizontal overflow and uncaught browser exceptions.

The follow-up walkthrough in the VS Code browser used the same `dev` revision and preview schema. A staff booking for a temporary guest took the free-seat count from 8 to 6. Cancelling it brought the count back to 8 in the API and `slot_table_free`. The cancelled reservation and its two assigned seats stayed in the database as history. Mailpit captured no email for that guest.

The Playwright rerun also checked PostgreSQL in read-only transactions. It confirmed that a capacity conflict returned `409 NOT_ENOUGH_SEATS` without creating the hiker, that changing a temporary password cleared `must_change_password`, and that the password recovery token was set to expire after 24 hours and marked used after confirmation.

The slot integration test from remote commit `6822b94` passed all six cases in a separate schema.

## Frontend

From `App/frontend`:

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
```

Vitest runs the unit and integration tests under `tests/` in jsdom. API calls are mocked: passing these tests does not verify that Express routes exist or PostgreSQL queries work. `npm.cmd run test:watch` starts watch mode. The production build verifies the Vite bundle.

The manifest also defines `lint`, but this checkout has no ESLint dependency or configuration. It is not a configured validation gate.

## Backend

The backend reads PostgreSQL settings from `App/docker/.env`. Prefer an isolated schema for database-backed tests so fixture cleanup does not affect development data. The PostgreSQL role needs permission to create schemas in the configured database.

From `App/backend`:

```powershell
npm.cmd ci
npm.cmd run test:isolated -- --test-concurrency=1
```

`scripts/test-isolated.js` creates a schema with a unique name, applies `App/docker/postgres/schema.sql`, starts the Node.js test runner with that schema as `search_path`, then drops the schema in `finally`. Seed data is not required. Allow the wrapper to finish so cleanup can run.

Run selected scenarios with the same isolation:

```powershell
npm.cmd run test:isolated -- --test-concurrency=1 tests/e2e/staff_and_reset_test.js
npm.cmd run test:isolated -- --test-concurrency=1 tests/e2e/staff_test.js tests/e2e/password_test.js
```

Unit tests can run without a live database. In PowerShell:

```powershell
$unitTestFiles = @(Get-ChildItem -Path tests/unit -Recurse -Filter '*test.js' | ForEach-Object { $_.FullName })
node --import tsx --test --test-concurrency=1 @unitTestFiles
```

`npm.cmd test` runs the complete backend suite directly against the configured database, without the isolation wrapper. Some tests delete fixtures by matching names, email patterns, or slot dates. Use the isolated command for a development database. Email tests use mocks or local fake SMTP servers; they do not require real SMTP credentials.

In backend tests, write `void` before every `describe(`, `it(` and `test(` call of `node:test`, for example `void it("returns 404 …", async () => { … })`. These functions return a promise that the test runner handles itself, but SonarCloud rule `javascript:S9383` reports every promise that is not awaited or marked with `void`. Do not use `await` instead: it would change how the runner collects the tests inside a `describe`.

## Historical review baseline

These results were obtained on **20 November 2026**, at source commit `1e7e8c3`, with Node.js `22.14.0` and the locally installed dependencies. They describe the review run, not a fresh `npm ci` run or the outcome after future integration changes.

| Check | Result |
| --- | --- |
| Frontend unit/integration tests | 32 files passed; 238 tests passed |
| Frontend production build | Passed |
| Backend unit tests | 192 passed; 25 failed |
| Backend integration/E2E tests | 81 passed; 54 failed; 3 cancelled |
| SonarCloud | Quality Gate failed: new-code reliability rated C; A required |

Backend unit tests ran with `--test-concurrency=1`. Integration/E2E tests ran with the same concurrency, an isolated PostgreSQL schema, and a diagnostic `--test-timeout=15000` per file. Three files reached that timeout:

- `tests/integration/service_and_controller/confirmation_test.js`
- `tests/integration/service_and_controller/staff_and_reset_test.js`
- `tests/integration/service_and_controller/staff_reservations_test.js`

The counts include file-level import and timeout failures plus cancelled tests. At that revision, the password-reset email template was missing validation expected by two of its unit tests.

The MH-07 end-to-end file passed its staff booking, temporary-hiker search, password-reset lifecycle, and transaction rollback scenarios. It does not verify the ordinary mandatory password-change path: the password-change and employee routes were failing at that revision.

To reproduce the bounded integration/E2E run from `App/backend`:

```powershell
$integrationTestFiles = @(Get-ChildItem -Path tests/integration,tests/e2e -Recurse -Filter '*test.js' | ForEach-Object { $_.FullName })
npm.cmd run test:isolated -- --test-concurrency=1 --test-timeout=15000 @integrationTestFiles
```

## Integration scenarios

In addition to the suites, verify these flows against the real API with PostgreSQL and a local fake SMTP inbox:

1. A warden lists and creates an employee; employee and hiker roles cannot manage employees.
2. A staff-created full hiker and a new employee log in with temporary passwords, receive `mustChangePassword: true`, complete `PUT /auth/password`, and use protected APIs with the existing session.
3. Wrong/current/reused passwords and invalid registration lengths return the expected validation errors without changing stored credentials.
4. Staff book for existing, full new, and temporary hikers; duplicate-email or capacity failures leave no orphan hiker or partial reservation.
5. Password recovery sends a local test email, accepts a valid token once, rejects expired/reused tokens, and clears the temporary-password flag.
6. Existing hiker booking/change flows and the MH-08 cancellation behavior integrated from `dev` still work, including seat release and email outcomes.

Keep the test conditions and source revision with any new result report.
