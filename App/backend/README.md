# Backend

The backend is an Express API on Node.js; PostgreSQL is accessed through the `pg` connection pool. The API listens on port `4000` with base path `/api/v1` and reads its settings from `App/docker/.env`.

This guide covers only the backend details. To create the database, load test data, start Mailpit, run the backend and run the tests, see the [main README](../../README.md#database-setup). For the supported flows, see the [implementation status](../../documentation/implementation-status.md).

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

Modules live under `src/routes`, `src/controllers`, `src/services`, `src/database` (repositories and the `pg` pool), `src/jobs`, `src/emails` (templates and the SMTP sender), `src/middlewares` (authentication, roles, and errors), `src/errors`, and `src/utils`. `staff.routes.js` declares most `/staff/...` paths, including `/staff/hikes/active` and `/staff/occupancy`, and is mounted once at `/api/v1`; `hikeAlert.routes.js` declares `/staff/hike-alerts`.

## Runtime configuration

| Variables | Purpose |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | PostgreSQL connection; `DB_PORT` defaults to `5432` |
| `JWT_SECRET` | Signs/verifies login cookies; replace the example value |
| `CLIENT_URL` | Browser CORS origin (default `http://localhost:5173`), base URL for `/reset-password?token=...`, and base URL of the active hikes link in the missing-hiker email (`/staff/hikes`) |
| `PORT`, `HOST` | Listener; default `4000` and `0.0.0.0` |
| `NODE_ENV` | Cookie `secure` is enabled when set to `production` |
| `FRONTEND_DIST` | Docker image only: folder of the built frontend, served by the API with `index.html` for the React Router pages; unset in development, where Vite serves the frontend |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | SMTP settings; see [Emails](../../README.md#emails-development-only) |

The backend loads the environment through the database connection module before server startup. Restart the process after editing `.env`. The frontend calls `http://localhost:4000/api/v1` unless it is built with another `VITE_API_ORIGIN`; changing `PORT` or `CLIENT_URL` alone does not change that URL. See the [frontend guide](../frontend/README.md).

## Behavior without SMTP

When SMTP is unavailable, bookings still commit with `confirmationSent: false`, recovery requests still return `202`, and missing-hiker alerts are still created and shown as pop-ups, with their email retried every minute.

## Further reading

- [API documentation](../../documentation/api.md): endpoints, request and response contracts, error codes, and concurrency rules of every story.
- [Database reference](../../documentation/database.md): tables, constraints, locks, and the `hike_alert` job queries.
- [Technical guides](../../README.md#current-implementation) of each story (MH-01 to MH-24) and the [complete documentation index](../../documentation/README.md).
