# MH-12 - Monitor occupancy

- **Business value:** 930
- **Requirement source:** MH-12 (shared course requirements)

## User story

As a staff member (`employee` or `warden`), I want to monitor meal slot occupancy across a day or a week, so that I can track booked and free seats per slot and per table and prepare meals accordingly.

## Purpose and scope

Staff can inspect the occupancy of every meal time slot (MH-02) over a selected day or week, seeing total capacity, booked seats, free seats, number of confirmed bookings, and the seat breakdown for each table. The view is read-only: it does not modify slots, table layouts, or reservations.

Showing individual booking details, hiker names, and dietary restrictions or allergies is covered by `GET /api/v1/reservations` (MH-05), so those details are excluded from MH-12.

## Rules

- **Confirmed bookings only:** only `confirmed` reservations count as booked. Seats belonging to `cancelled` reservations (MH-08) are immediately available again (as in MH-04). Reservations entered by staff (MH-07) count the same way as web bookings.
- **Aggregates and table breakdown:** for each slot, `bookedSeats` is the sum of seats taken by confirmed bookings, `freeSeats = totalSeats - bookedSeats`, and `reservationCount` is the number of confirmed bookings (parties). `tables` reports `tableNumber`, `seats`, `bookedSeats`, and `freeSeats` for every table of the slot, ordered by `tableNumber`.
- **Period and timezone:** a slot belongs to the calendar day on which it **starts** in hut local time (`Europe/Rome`), as in MH-09, handling daylight saving time transitions (23- or 25-hour days) accurately.
- **Maximum query range:** `to` must not precede `from`, and the period spans at most 31 days (`to - from <= 30`), allowing a full month in a single request.
- **Past slots included:** slots that have already started or ended are included so staff can compare demand with previous services. Numbers are computed live from current bookings rather than frozen.

## Actors and access control

- Staff (`employee` and `warden`, logged in with password changed): can access `/staff/occupancy` and call `GET /api/v1/staff/occupancy`.
- Hikers (`hiker`): `403 FORBIDDEN_ROLE` on the API; redirected away from `/staff/occupancy` on the frontend.
- Unauthenticated users: `401 NOT_AUTHENTICATED`. Users with `must_change_password = true`: `403 PASSWORD_CHANGE_REQUIRED`.

## API contract

| API | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/staff/occupancy?from=YYYY-MM-DD&to=YYYY-MM-DD` | staff (`employee`, `warden`) | Return occupancy totals and per-table seat breakdown for every slot starting in `[from, to]` |

`GET /api/v1/staff/occupancy` requires both `from` and `to` in `YYYY-MM-DD` format (`Europe/Rome`) and returns `200` with an array of slots ordered by `startAt` ascending and then by `id` (or an empty array if none exist). It answers `400 INVALID_INPUT` when `from` or `to` is missing or invalid, `to < from`, or the range exceeds 31 days. Full formats and errors are in the [API documentation](../api.md#mh-12--monitor-occupancy).

## Data model and concurrency

MH-12 adds no table, column, or view; it builds on `slot`, `slot_table`, `reservation`, and the `slot_table_free` view; see [database.md](../database.md#112-view-slot_table_free).

- **Single-snapshot read:** table occupancy (`seats - free_seats` from `slot_table_free`), slot seat totals, and `reservationCount` (count of `confirmed` rows in `reservation`) are read in a single query so all figures belong to the same database snapshot.
- **Day filtering and ordering:** slots are filtered with `(s.start_at AT TIME ZONE 'Europe/Rome')::date BETWEEN from AND to` and ordered by `start_at, id`.
- **No locks:** MH-12 is strictly read-only and acquires no row or advisory locks, so it never blocks or waits for concurrent bookings (MH-01, MH-07) or cancellations (MH-08).

## Frontend behavior

**Occupancy** (`/staff/occupancy`) is reachable from the staff navigation bar and staff home page, supporting `?view=week&date=YYYY-MM-DD` and `?view=day&date=YYYY-MM-DD`.

- **Toolbar and refresh:** displays an `Updated at ...` timestamp, a **Refresh** button to re-fetch live counts after bookings or cancellations, a **Week** / **Day** toggle, previous/next navigation arrows (`‹`, `›`), and a **Today** shortcut.
- **Week view:** renders a Monday-to-Sunday grid of slots with occupancy status badges (`Available`, `Almost full` from 80% occupancy, `Full`, and `Concluded` for ended slots). Selecting a slot opens its detail panel below with slot totals (`X of Y seats booked · Z free · N bookings`), ordered per-table cards (`Table 1`, `Table 2`, …), and a **See the bookings of this slot** link to `/staff/bookings?date=YYYY-MM-DD&slot=ID`.
- **Day view:** switches to the selected slot's day, displaying a **Daily total** summary card (total booked seats vs daily capacity across all slots of the day) above individual slot cards with visible per-table breakdowns and direct links to `/staff/bookings?date=YYYY-MM-DD&slot=ID`.
- **Empty period:** when a week or day has no configured slots, displays an empty state (*"No slots in this week."* or *"No slots on this day."*) with a direct link to **Time slots**.

## Implementation

- Routes/controller: `App/backend/src/routes/staff.routes.js`, `App/backend/src/controllers/occupancy.controller.js`
- Business logic and persistence: `App/backend/src/services/occupancy.service.js`, `App/backend/src/database/occupancy.repository.js`
- Schema view reused: `slot_table_free` in `App/docker/postgres/schema.sql`
- UI page and navigation: `App/frontend/src/pages/StaffOccupancy.jsx`, `App/frontend/src/pages/StaffHome.jsx`, `App/frontend/src/pages/StaffBookings.jsx`, `App/frontend/src/components/common/Navbar.jsx`, `App/frontend/src/App.jsx`
- Occupancy components: `App/frontend/src/components/occupancy/` (`DayOccupancyView.jsx`, `OccupancyStates.jsx`, `OccupancyStatus.jsx`, `OccupancyToolbar.jsx`, `SlotOccupancyButton.jsx`, `SlotOccupancyDetail.jsx`, `WeekOccupancyGrid.jsx`, `WeekOccupancyList.jsx`, `occupancyErrors.js`)
- Hooks, helpers and API service: `App/frontend/src/hooks/useOccupancy.js`, `App/frontend/src/hooks/useMediaQuery.js`, `App/frontend/src/utils/occupancy.js`, `App/frontend/src/utils/weeks.js`, `App/frontend/src/services/occupancyApi.js`
- API reference: [API documentation](../api.md#mh-12--monitor-occupancy)

## Verification

- Backend unit, integration, and end-to-end tests cover role/auth checks, date and 31-day range validation, DST day boundaries in `Europe/Rome`, exclusion of cancelled bookings, inclusion of past slots, and per-table seat counts: [End-to-end tests](../../App/backend/tests/e2e/occupancy_test.js), [repository and service tests](../../App/backend/tests/integration/repository_and_service/occupancy_test.js), [service and controller tests](../../App/backend/tests/integration/service_and_controller/occupancy_test.js), and unit tests (`App/backend/tests/unit/controllers/occupancy.controllers_test.js`, `App/backend/tests/unit/services/occupancy.services_test.js`, `App/backend/tests/unit/repositories/occupancy.repository_test.js`).
- Frontend unit and integration tests cover Week and Day views, Daily total aggregation, slot selection, table breakdown rendering, Refresh updates, empty period state, and links to `/staff/bookings`: [Staff occupancy integration tests](../../App/frontend/tests/integration/api/StaffOccupancy.test.jsx) and unit tests (`App/frontend/tests/unit/components/occupancyErrors.test.js`, `App/frontend/tests/unit/services/occupancyApi.test.js`, `App/frontend/tests/unit/utils/occupancy.test.js`).
- The test commands and results for the integrated story are recorded in the [testing guide](../testing.md#latest-validation).