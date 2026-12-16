# Backend

The backend is an Express API running on Node.js. PostgreSQL is accessed through the `pg` connection pool; **the application does not use MySQL**. The API reads database, JWT, CORS, and SMTP settings from `App/docker/.env` through `dotenv`.

See the [implementation status](../../documentation/implementation-status.md) for the supported flows.

## Local setup without Docker

1. Start PostgreSQL and create an application role plus an empty `mountainhut_db` database.
2. If `App/docker/.env` does not exist, copy `App/docker/.env.example` to that path. Set the local database values (`DB_HOST=localhost`, `DB_PORT=5432`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`), replace the example `JWT_SECRET`, and set `CLIENT_URL` to the frontend origin used for CORS and password-reset links.
3. Apply `App/docker/postgres/schema.sql` to the empty database. Running it again is harmless, but it is not a migration: existing tables are skipped and do not get new columns or constraints.
4. Run the backend in `App/backend`.

   ```powershell
   npm.cmd ci
   $env:HOST = '127.0.0.1'
   npm.cmd run dev
   ```

The API listens on port `4000`; its base path is `/api/v1`. Start the frontend separately from `App/frontend`. See the [application quick start](../README.md) and [repository local setup](../../README.md#local-postgresql-no-docker).

## Optional Docker database

Docker Compose is an alternative to a local PostgreSQL service. From `App/docker`, run `docker compose up -d db`. The Compose image is PostgreSQL 16 and uses port `55432` by default from `.env.example`; configure the backend `.env` to match the selected setup.

Start the Mailpit service from `App/docker` with `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d mailpit`. The [local inbox](http://localhost:8025) captures messages sent to SMTP port `1025`. The development override also loads test data when it initializes a fresh Compose database volume. When SMTP is unavailable, bookings still commit with `confirmationSent: false`, recovery requests still return `202`, and missing-hiker alerts are still created and shown as pop-ups, with their email retried every minute.

## Components and endpoints

| Area | Main modules | Behavior |
| --- | --- | --- |
| HTTP configuration | `src/app.js`, `src/server.js` | JSON parsing, CORS, cookies, routes, centralized errors, listener, and the start of the alert job |
| Authentication/recovery | `auth.routes.js`, `auth.controller.js`, `auth.service.js`, `auth.repository.js` | Registration, sessions, mandatory password change, and email recovery |
| Staff booking | `staff.routes.js`, `staffReservations.controller.js`, `staffReservations.service.js`, `staffReservations.repository.js` | `POST /api/v1/staff/reservations`; account/guest creation and booking in one transaction |
| Hiker search | `hikers.controller.js`, `hikers.service.js`, `hikers.repository.js` | `GET /api/v1/staff/hikers?q=` for employees and wardens |
| Reservations/requirements | `reservation.routes.js`, `reservation.controller.js`, `reservation.service.js`, `reservation.repository.js` | Hiker booking and changes, booking lists, and hiker cancellations |
| Slots/availability | `slot.*`, `availability.*`, `tableAssignment.service.js` | Slot/table creation, weekly schedule copy, menus, the public slot list, advisory availability, and allocation under slot locks |
| Occupancy | `occupancy.controller.js`, `occupancy.service.js`, `occupancy.repository.js` | `GET /api/v1/staff/occupancy`; booked and free seats by slot and table (MH-12) |
| Hikes | `hike.routes.js`, `hike.controller.js`, `hike.service.js`, `hike.repository.js`, `utils/hikeRules.js` | Predefined hikes, hike registration, the hiker's hikes, party changes, completion, and the staff active hikes list (MH-20 to MH-23) |
| Hike alerts | `hikeAlert.routes.js`, `hikeAlert.controller.js`, `hikeAlert.service.js`, `hikeAlert.repository.js`, `jobs/hikeAlertJob.js` | `GET /api/v1/staff/hike-alerts` and the job that creates the missing and return alerts and emails them (MH-24) |
| Email | `confirmationEmail.service.js`, `passwordResetEmail.service.js`, `hikeAlert.service.js`, `emails/` | Booking confirmation, update and cancellation emails, password recovery, and the missing-hiker and hiker-returned emails |
| Employee management | `staff.controller.js`, `staff.service.js`, `staff.repository.js` | Employee listing and creation for wardens |

Modules live under `src/routes`, `src/controllers`, `src/services`, `src/database`, and `src/jobs`. `staff.routes.js` declares most `/staff/...` paths, including `/staff/hikes/active` and `/staff/occupancy`, and is mounted once at `/api/v1`; `hikeAlert.routes.js` declares `/staff/hike-alerts`.

## Runtime configuration

| Variables | Purpose |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | PostgreSQL connection; match the selected local/Docker setup |
| `JWT_SECRET` | Signs/verifies login cookies; replace the example value |
| `CLIENT_URL` | Browser CORS origin, base URL for `/reset-password?token=...`, and base URL of the active hikes link in the missing-hiker email (`/staff/hikes`) |
| `PORT`, `HOST` | Listener; default `4000` and `0.0.0.0` |
| `NODE_ENV` | Cookie `secure` is enabled when set to `production` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | SMTP adapter settings; defaults in `.env.example` target local Mailpit |

The backend loads the environment through the database connection module before server startup. Restart the process after editing `.env`. The frontend calls `http://localhost:4000/api/v1` unless it is built with another `VITE_API_ORIGIN`; changing `PORT` or `CLIENT_URL` alone does not change that URL. See the [frontend guide](../frontend/README.md).

## Tests

```powershell
npm.cmd run test:isolated -- --test-concurrency=1
```

Integration and end-to-end tests require PostgreSQL. The email tests use mocks or a local fake SMTP server. `npm test` bypasses schema isolation and runs directly against the configured database.

To run against a fresh schema without changing development data:

```powershell
npm.cmd run test:isolated -- --test-concurrency=1
# Bound each file while diagnosing hangs:
npm.cmd run test:isolated -- --test-concurrency=1 --test-timeout=30000
# Run only the employee account scenarios:
npm.cmd run test:isolated -- --test-concurrency=1 tests/e2e/staff_test.js tests/e2e/password_test.js
```

The runner uses the PostgreSQL connection in `App/docker/.env`. The database role needs permission to create schemas. The runner loads `schema.sql` into a unique schema, runs the tests with that search path, and drops the schema at the end. The tests create their own fixtures.

See the [testing guide](../../documentation/testing.md#latest-validation) for the suite and browser results.

## Employee accounts and password changes

- `POST /api/v1/staff/employees`: wardens create employees with a temporary password.
- `GET /api/v1/staff/employees`: wardens list employees by last name and first name.
- `PUT /api/v1/auth/password`: authenticated users change their own password using `currentPassword` and `newPassword` (at least eight characters, different from the current password).

Login and `/auth/me` return `mustChangePassword`. While the flag is true, protected APIs return `403 PASSWORD_CHANGE_REQUIRED`. Profile, logout, and password change remain accessible. Authentication reads the current role and flag from PostgreSQL on each request. Passwords are stored as salted hashes.

These APIs use the existing `app_user.must_change_password` column in the repository schema. Existing databases must already match `App/docker/postgres/schema.sql`; the application does not run migrations automatically. See the [authentication and staff API contracts](../../documentation/api.md#authentication-api-shared-by-all-stories).

## Staff-created hikers and password recovery

MH-07 accepts exactly one of `hikerId`, `newHiker`, or `temporaryHiker` in a staff reservation. A new full hiker receives a generated 12-character password returned once to staff, with `must_change_password = true`. A temporary hiker has no email or credentials. Allocation uses the same table policy as web booking, but staff may book until the slot starts instead of closing two hours beforehand.

`POST /api/v1/auth/password-reset/request` returns `202` for valid email input whether or not an account exists. Existing users receive a 24-hour token through SMTP, stored only as a SHA-256 hash. `POST /api/v1/auth/password-reset/confirm` atomically replaces credentials, clears the flag, and consumes the presented token plus other still-valid tokens for that user. Account locks serialize token creation and reset confirmation. Email failure is logged without revealing account existence in the normal request response.

## Weekly schedule copy (MH-09)

Employees and wardens copy every slot of a source week, with its tables, into 1 to 12 consecutive future weeks with `POST /api/v1/slots/copy-week`; `copyMenus: true` also copies the menus. The slots of the target weeks are replaced only if none of them has a reservation of any status. The copy runs in one transaction: it takes the slot-creation advisory lock first and then locks the source and target slot rows in ascending `id` order, the same order used by booking changes. See the [MH-09 API contract](../../documentation/api.md#mh-09--repeat-a-weekly-schedule).

## Staff menus (MH-10)

Employees and wardens can save or remove a slot menu with `PUT /api/v1/slots/:id/menu`, read it in `GET /api/v1/slots/:id`, and list existing menus for reuse with `GET /api/v1/staff/menus`. Menu edits close when the slot starts. See the [MH-10 API contract](../../documentation/api.md#mh-10--define-menus).

For a database initialized before `slot.menu` was added to `schema.sql`, apply this change once using the table owner. Existing slots start with a `NULL` menu.

```sql
ALTER TABLE slot ADD COLUMN IF NOT EXISTS menu VARCHAR(5000);
```

## Public meal details (MH-11)

The public `GET /api/v1/slots?date=` returns the `menu` of each slot (`null` when staff have not written one), so visitors and hikers can see the meal times and menus of a day without logging in. MH-11 adds no endpoint, table or lock. See the [MH-11 API contract](../../documentation/api.md#mh-11--view-meal-details).

## Occupancy (MH-12)

Employees and wardens read the booked and free seats of every slot in a period of at most 31 days with `GET /api/v1/staff/occupancy?from=&to=`. Only confirmed bookings count, a slot belongs to the day on which it starts in `Europe/Rome`, and past slots are included. The totals of a slot and of its tables come from a single query on the `slot_table_free` view, so they belong to the same snapshot; the read takes no locks. See the [MH-12 API contract](../../documentation/api.md#mh-12--monitor-occupancy).

## Hike registration (MH-20)

Logged-in hikers list the predefined hikes with `GET /api/v1/predefined-hikes`, register a hike with `POST /api/v1/hikes` and list their own hikes with `GET /api/v1/me/hikes`. The departure must be in the future and the hike must not overlap another hike of the same hiker. A per-hiker advisory lock makes these checks and the insert run one at a time for each hiker. See the [MH-20 API contract](../../documentation/api.md#mh-20--register-a-hike).

The predefined hikes are inserted by `seed.sql`, not `schema.sql`, so a database without seed data has none. A development database created from an older `schema.sql` may lack the `hike`, `predefined_hike`, `hike_party_member` and `hike_alert` tables, the `completed_at` and `party_size` columns of `hike`, or the `CHECK` constraints of `hike` and `predefined_hike` on `destination` and `route`. Recreate it from the current `schema.sql` and `seed.sql` if its data can be lost.

## Safe arrival (MH-22)

A logged-in hiker marks one of their own hikes as completed with `POST /api/v1/hikes/:id/complete`, at any time. The backend sets `hike.completed_at` once, with the database clock; a hike completed before its departure is cancelled. The hike responses of MH-20 also return `completedAt`, `status` (`planned`, `in_progress`, `completed`, `cancelled`) and `overdue`, computed in SQL with `now()`, so no status column is stored. In the MH-20 overlap check, a completed hike counts only until `completed_at` and a cancelled one not at all. The update keeps `completed_at IS NULL` in its `WHERE`, so two requests at the same time complete the hike once: the second one gets `409 HIKE_ALREADY_COMPLETED`. See the [MH-22 API contract](../../documentation/api.md#mh-22--confirm-safe-arrival).

## Active hikes (MH-21)

Employees and wardens list the hikes that have started and are not completed with `GET /api/v1/staff/hikes/active`, ordered by `expectedReturnAt` and then by `id`. Each hike returns `overdue` (the expected return time has passed) and `missing` (2 hours later, `MISSING_AFTER_HOURS` in `utils/hikeRules.js`, the same threshold as MH-24), both computed in SQL with `now()`, with the hiker's name and phone and the `partySize`. The list is computed on each request, so it needs no job; the frontend requests it again every minute. See the [MH-21 API contract](../../documentation/api.md#mh-21--view-active-hikes).

## Party members (MH-23)

`POST /api/v1/hikes` also accepts the optional `partySize`, which counts the hiker, and `partyMembers`, the other members the hiker knows (first name, last name, optional phone). The members can be at most `partySize - 1`, and only with a `partySize`. The hike and its `hike_party_member` rows are saved in the same MH-20 transaction. Before the departure, `PUT /api/v1/hikes/:id/party` replaces the whole party of one of the hiker's hikes: one transaction locks the hike row with `FOR UPDATE`, refuses a completed or cancelled hike (`409 HIKE_ALREADY_COMPLETED`) or a started one (`422 DEPARTURE_IN_PAST`), then updates `party_size` and replaces the members. The hike responses, including the one of `POST /api/v1/hikes/:id/complete`, return `partySize` and `partyMembers`. See the [MH-23 API contract](../../documentation/api.md#mh-23--register-party-members).

## Missing-hiker alerts (MH-24)

`server.js` starts the alert job with the API server (`startHikeAlertJob` in `src/jobs/hikeAlertJob.js`): a first run at startup, so alerts due while the server was down are created at once, then one run every minute. A run that is still in progress is not doubled within the process, and `pg_try_advisory_lock(hashtext('hike-alert-job'))` lets only one run proceed across processes. Each run, in one transaction, creates in `hike_alert` the missing alert due for each hike that is not completed at least 2 hours after its expected return (`hours_late` from 2 to 6, the latest one only) and a return alert for each completed hike that already had a missing alert. Two partial unique indexes and `ON CONFLICT DO NOTHING` create each alert once, also after a restart. After the commit, the run emails the unsent alerts to every warden and records `email_sent_at`; a failed email stays unsent and is retried at the next run. With no warden accounts, the alerts are shown as pop-ups and stay unsent.

Staff read the alerts for the pop-ups with `GET /api/v1/staff/hike-alerts`: the latest missing alert of each hike that is still missing, then the return alerts of the last 24 hours. See the [MH-24 API contract](../../documentation/api.md#mh-24--identify-overdue-hikers) and the [`hike_alert` table](../../documentation/database.md#111-hike_alert).

## Story implementation guides

- [MH-01 - Book a table](../../documentation/stories_detail/MH-01-book-a-table.md)
- [MH-02 - Define slot capacity](../../documentation/stories_detail/MH-02-define-slot-capacity.md)
- [MH-03 - Receive confirmation](../../documentation/stories_detail/MH-03-receive-confirmation.md)
- [MH-04 - Check availability](../../documentation/stories_detail/MH-04-check-availability.md)
- [MH-05 - Party requirements](../../documentation/stories_detail/MH-05-party-requirements.md)
- [MH-06 - Change a booking](../../documentation/stories_detail/MH-06-change-a-booking.md)
- [MH-07 - Reserve for a hiker](../../documentation/stories_detail/MH-07-reserve-for-a-hiker.md)
- [MH-08 - Cancel a booking](../../documentation/stories_detail/MH-08-cancel-a-booking.md)
- [MH-09 - Repeat a weekly schedule](../../documentation/stories_detail/MH-09-repeat-a-weekly-schedule.md)
- [MH-10 - Define menus](../../documentation/stories_detail/MH-10-define-menus.md)
- [MH-11 - View meal details](../../documentation/stories_detail/MH-11-view-meal-details.md)
- [MH-12 - Monitor occupancy](../../documentation/stories_detail/MH-12-monitor-occupancy.md)
- [MH-20 - Register a hike](../../documentation/stories_detail/MH-20-register-a-hike.md)
- [MH-21 - View active hikes](../../documentation/stories_detail/MH-21-view-active-hikes.md)
- [MH-22 - Confirm safe arrival](../../documentation/stories_detail/MH-22-confirm-safe-arrival.md)
- [MH-23 - Register party members](../../documentation/stories_detail/MH-23-register-party-members.md)
- [MH-24 - Identify overdue hikers](../../documentation/stories_detail/MH-24-identify-overdue-hikers.md)
- [Complete documentation index](../../documentation/README.md)
