# MH-24 - Identify overdue hikers

- **Business value:** 928
- **Requirement source:** MH-24 (shared course requirements)

## User story

As an employee, I want to be alerted when a hiker has not checked in by the expected time, so that I can assess the situation and initiate the appropriate safety procedure.

## Purpose and scope

When a registered hike (MH-20) has not been marked as completed (MH-22) at least 2 hours after its expected return time, the system considers the hiker missing and alerts staff with a pop-up in the web app and an email to the wardens, repeating hourly up to 6 hours late. If a missing hiker subsequently marks the hike as completed, the system sends a return alert (pop-up for staff and email to the wardens) so any safety procedure can be stopped.

Showing the active hikes list is MH-21. Giving the hiker's emergency contact, notes and party members to the warden for rescue services is MH-25, so those details are excluded from MH-24 alerts.

## Rules

The course notes and clarifications on MH-24 set these rules:

- **Missing threshold:** a hike not completed **2 hours** after `expectedReturnAt` is considered missing, and the first alert is created.
- **Hourly reminders up to 6 hours:** a new alert is sent every following hour until **6 hours** after `expectedReturnAt` (at most 5 missing alerts per hike: at 2, 3, 4, 5 and 6 hours late). After the sixth hour no further alerts are sent, while the hike stays missing until completed.
- **Channels:** every alert triggers a **pop-up** in the web app for staff (`employee` and `warden`) and an **email** to all users with role `warden`.
- **Stop on completion or cancellation:** alerts stop as soon as the hiker marks the hike as completed (MH-22). A hike completed in time or cancelled before departure is never missing.
- **Return after an alert:** when a hike that already has at least one missing alert is marked as completed, one **return alert** (`returned`) is created and delivered as a pop-up to staff and an email to the wardens, stating that no follow-up action is required.

The application adds these rules:

- **Downtime handling:** if the server was down or unreachable while multiple hourly alerts became due, only the latest `hoursLate` alert is created and emailed when the server returns, avoiding a burst of outdated notifications.
- **"At least 6 h late":** when `hoursLate` reaches 6, the email subject and pop-up display `"at least 6 h late"` (`"At least 6 hours late"` in the pop-up heading), alongside the expected return time so the actual delay remains readable.
- **Email retry:** if SMTP delivery fails, `email_sent_at` stays `NULL` and the next 1-minute job run retries sending the latest unsent missing alert of each still-missing hike and every unsent return alert. Pop-ups do not depend on email delivery.
- **Email content:** the missing-hiker email has the hiker's name and phone, the party size, the destination, route and passage points, and the departure and expected return in hut time, with a link to the active hikes page (`<CLIENT_URL>/staff/hikes`) when `CLIENT_URL` is set. The return email says that the hiker is back and no follow-up action is required; if no missing alert of that hike reached the wardens by email, it adds "Earlier alerts about this hike may not have reached you by email: check the app."
- **No wardens:** without any user with role `warden` there is nobody to email, so the alerts stay unsent and are tried again at the next run. The pop-ups still appear.
- **Per-browser pop-up tracking:** seen alert IDs are stored in browser `localStorage` per staff user, not in the database, so each staff member sees each alert once per browser.

## Actors and access control

- Staff (`employee` and `warden`, logged in with password changed): poll `GET /api/v1/staff/hike-alerts` every minute across all pages and see the pop-up dialogs.
- Wardens (`warden`): receive the missing-hiker and hiker-returned emails.
- Hikers (`hiker`): `403 FORBIDDEN_ROLE` on `GET /api/v1/staff/hike-alerts`; no polling runs and no alerts are shown.
- Unauthenticated users: `401 NOT_AUTHENTICATED`. Users with `must_change_password = true`: `403 PASSWORD_CHANGE_REQUIRED`.

## API contract

| API | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/staff/hike-alerts` | staff (`employee`, `warden`) | Return the latest missing alert for each hike still missing, followed by return alerts created in the last 24 hours |

`GET /api/v1/staff/hike-alerts` takes no parameters and returns `200` with a JSON array ordered with `"missing"` alerts first (`expectedReturnAt` ascending, then `id`), followed by `"returned"` alerts from the last 24 hours (`createdAt` descending, then `id`). For `"returned"` alerts, `hoursLate` is `null` and `hike.completedAt` is included. Full formats and errors are in the [API documentation](../api.md#mh-24--identify-overdue-hikers).

## Data model and concurrency

Alerts are stored in `hike_alert`; see [database.md](../database.md#111-hike_alert).

- **Uniqueness:** two partial unique indexes (`hike_alert_missing_unique` on `(hike_id, hours_late) WHERE kind = 'missing'` and `hike_alert_returned_unique` on `(hike_id) WHERE kind = 'returned'`) together with `INSERT ... ON CONFLICT DO NOTHING` ensure each alert is created at most once, even across server restarts.
- **Background job locking:** `startHikeAlertJob` runs at server startup and every 60 seconds inside the API server process (`server.js`). Each run acquires a PostgreSQL session advisory lock (`pg_try_advisory_lock(hashtext('hike-alert-job'))`) and releases it in `finally` (closing the pooled connection on unlock error), ensuring only one run executes at a time even across multiple server processes.
- **Transactional creation and post-commit emails:** `createDueAlerts` inserts due `missing` alerts (using the database clock, `hours_late` capped at `6`) and `returned` alerts in a single transaction. After commit, `findUnsentAlerts` selects only the latest unsent `missing` alert for hikes still having `completed_at IS NULL` and unsent `returned` alerts, sends one email per alert to all wardens, and sets `email_sent_at`.

## Frontend behavior

`<HikeAlerts />` is mounted at the application root (`App.jsx`) so pop-ups appear over any page while a staff member is logged in.

- **Polling and multi-tab sync:** `useHikeAlerts` fetches `GET /api/v1/staff/hike-alerts` on mount and every 60 seconds, ignoring out-of-order responses. Shown alert IDs are saved per user in `localStorage` (`seenHikeAlerts.js`, with an in-memory fallback) and synchronized across open tabs via the `storage` event; hidden tabs defer displaying queued pop-ups until visible (`visibilitychange`).
- **Sequential modals:** alerts are shown one at a time (`missing` before `returned`), with a `"X of Y"` counter when multiple alerts are queued. Clicking outside does not dismiss an alert (`closeOnOutsideClick={false}`), and `ModalDialog` preserves `inert` on `#root` when an alert opens on top of another open dialog.
- **Missing alert dialog:** red banner, `"<N> hours late"` or `"At least 6 hours late"`, hiker name and clickable `tel:` link, party size, destination, route, numbered passage points, departure and expected return in hut time (`Europe/Rome`), **Acknowledge** button, and **Open active hikes** link (`/staff/hikes`, MH-21).
- **Return alert dialog:** green banner, `"No follow-up action is required."`, hike destination and route, expected return and completion time in hut time, and **OK** button.

## Implementation

- Job and startup wiring: `App/backend/src/jobs/hikeAlertJob.js`, `App/backend/src/server.js`, `App/backend/src/app.js`
- Routes/controller: `App/backend/src/routes/hikeAlert.routes.js`, `App/backend/src/controllers/hikeAlert.controller.js`
- Business logic, rules and persistence: `App/backend/src/services/hikeAlert.service.js`, `App/backend/src/database/hikeAlert.repository.js`, `App/backend/src/utils/hikeRules.js`
- Email templates: `App/backend/src/emails/hikeAlertEmails.jsx` (`MissingHikerEmail`, `HikerReturnedEmail`)
- Schema: `hike_alert` table and unique indexes in `App/docker/postgres/schema.sql`
- UI components and hook: `App/frontend/src/App.jsx`, `App/frontend/src/components/alerts/HikeAlerts.jsx`, `App/frontend/src/components/alerts/HikeAlertDialog.jsx`, `App/frontend/src/components/common/ModalDialog.jsx`, `App/frontend/src/hooks/useHikeAlerts.js`
- API service and helpers: `App/frontend/src/services/hikeAlertApi.js`, `App/frontend/src/utils/hikeAlertFormat.js`, `App/frontend/src/utils/seenHikeAlerts.js`
- API reference: [API documentation](../api.md#mh-24--identify-overdue-hikers)

## Verification

- Backend unit, integration and end-to-end tests cover advisory job locking, missing alert creation (2–6h and downtime jump), return alert creation, email rendering and retry on SMTP failure, role/auth enforcement and `GET /api/v1/staff/hike-alerts` ordering: [End-to-end tests](../../App/backend/tests/e2e/hikeAlert_test.js), [repository and service tests](../../App/backend/tests/integration/repository_and_service/hikeAlert_test.js), [service and controller tests](../../App/backend/tests/integration/service_and_controller/hikeAlert_test.js), [service and job tests](../../App/backend/tests/integration/service_and_job/hikeAlert_test.js), and unit tests under `App/backend/tests/unit/`.
- Frontend unit and integration tests cover polling intervals, role gating, `localStorage` persistence and multi-tab `storage` sync, stacked modal focus/inert handling, and missing/returned dialog rendering: [API integration tests](../../App/frontend/tests/integration/api/HikeAlerts.test.jsx) and unit tests under `App/frontend/tests/unit/`.
- The test commands and results for the integrated story are recorded in the [testing guide](../testing.md#latest-validation).