# MH-09 - Repeat a weekly schedule

- **Business value:** 945
- **Requirement source:** MH-09 (shared course requirements)

## User story

As an employee, I want to repeat a weekly schedule, so that I do not have to configure recurring meal slots from scratch every week.

## Purpose and scope

Employees and the warden copy the meal slots and table layouts defined in [MH-02](MH-02-define-slot-capacity.md) from one source week to 1 to 12 consecutive target weeks starting after today. Each slot belongs to the week in which it starts in hut time (`Europe/Rome`).

## Rules

- **Week boundaries:** both `sourceWeekStart` and `targetWeekStart` are calendar dates in `YYYY-MM-DD` format and must fall on a Monday. A week spans `[Monday 00:00, next Monday 00:00)` in hut local time (`Europe/Rome`).
- **Horizon:** `weeks` is an integer between `1` and `12` (defaults to `1`). `targetWeekStart` must start strictly after today in hut local time (`422 TARGET_WEEK_NOT_VALID` otherwise).
- **Source and target separation:** the target range `[targetWeekStart, targetWeekStart + weeks * 7 days)` must not include `sourceWeekStart` (`422 TARGET_WEEK_NOT_VALID` otherwise). Copying from a later week into an earlier future week is allowed as long as the ranges do not include the source week.
- **Non-empty source week:** the source week must contain at least one slot (`404 NO_SLOTS_IN_SOURCE_WEEK` otherwise).
- **Target week replacement:** existing slots in the target weeks are replaced only when none of them has any reservations, cancelled reservations included (`409 TARGET_WEEK_HAS_RESERVATIONS` otherwise). Deleting a target slot cascades to its `slot_table` rows.
- **Daylight saving time:** copied slots keep the same day of the week and hut local wall-clock start and end times. Only if this would make the end not later than the start (possible for a night slot on a DST change) is the original slot duration kept instead.
- **Menus:** `copyMenus` is a boolean (defaults to `false`). When `false`, copied slots start with `menu` set to `NULL`; when `true`, each copied slot gets an independent copy of its source slot's `menu` (see [MH-10](MH-10-define-menus.md)).
- **No overlap:** if any created slot overlaps another existing slot outside the replaced target range, the whole operation is rolled back (`409 SLOT_OVERLAP`).

## Actors and access control

- `employee` and `warden`: allowed to repeat weekly schedules.
- Hikers and visitors: no access. The UI route `/staff/slots` (including `?mode=copy`) is guarded for `employee` and `warden`.

## API contract

| API | Access | Purpose |
| --- | --- | --- |
| `POST /api/v1/slots/copy-week` | staff | Copy all slots and tables from `sourceWeekStart` into `weeks` target weeks starting at `targetWeekStart` |

Returns `201 Created` with `{ createdSlots, replacedSlots }`. Full request and error schemas are in the [API documentation](../api.md#mh-09--repeat-a-weekly-schedule).

## Data model and concurrency

`POST /api/v1/slots/copy-week` runs in a single PostgreSQL transaction:

1. Acquires the slot-creation advisory lock of [MH-02](MH-02-define-slot-capacity.md) so the copy never runs concurrently with slot creation, single-slot table copy, or another weekly copy.
2. Locks all slots in the source week and target weeks with one `SELECT ... FOR UPDATE` in ascending `id` order, preventing deadlocks with booking flows ([MH-01](MH-01-book-a-table.md), [MH-06](MH-06-change-a-booking.md), [MH-07](MH-07-reserve-for-a-hiker.md)).
3. Verifies that the source week is non-empty and that no target slot has reservations, deletes the target slots, inserts the copied `slot` and `slot_table` rows with new sequence IDs, checks for overlaps, and commits.

See [database.md](../database.md) for table definitions and lock-ordering rules.

## Frontend behavior

- **Staff home shortcut:** the staff home page (`/` for employees and wardens) has a **"Copy week"** card that opens `/staff/slots?mode=copy`.
- **Slot capacity page:** `/staff/slots` provides the weekly schedule copy mode where staff pick the source Monday, target Monday, number of weeks (`1`–`12`), and whether to copy menus, displaying created and replaced slot counts or validation/conflict errors.

## Implementation

- Routes and controller: `App/backend/src/routes/slot.routes.js`, `App/backend/src/controllers/slot.controllers.js` (`copyWeekController`)
- Business logic and persistence: `App/backend/src/services/slot.service.js` (`copyWeek`), `App/backend/src/database/slot.repository.js` (`copyWeek`)
- UI: `App/frontend/src/pages/StaffHome.jsx`, `App/frontend/src/pages/SlotCapacity.jsx`
- API reference: [API documentation](../api.md#mh-09--repeat-a-weekly-schedule)

## Verification

- **Unit tests:** controller input validation and defaults (`App/backend/tests/unit/controllers/slot.controllers_test.js`), service day-offset and range validation (`App/backend/tests/unit/services/slot.services_test.js`), and repository SQL, DST handling, lock ordering, and rollback rules (`App/backend/tests/unit/repositories/slot.repository_test.js`).
- **Integration tests:** repository/service PostgreSQL transactions and concurrency (`App/backend/tests/integration/repository_and_service/copyWeek_test.js`) and HTTP route/controller integration (`App/backend/tests/integration/service_and_controller/copyWeek_test.js`).
- **End-to-end tests:** full authenticated staff copy-week workflows and conflict scenarios (`App/backend/tests/e2e/copyWeek_test.js`).