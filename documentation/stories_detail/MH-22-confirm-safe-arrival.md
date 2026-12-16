# MH-22 - Confirm safe arrival

- **Business value:** 931
- **Requirement source:** MH-22 (shared course requirements)

## User story

As a hiker, I want to mark my hike as safely completed, so that the hut knows no follow-up action is required.

## Purpose and scope

A logged-in hiker marks one of their own registered hikes (MH-20) as completed from My hikes. A completed hike leaves the active hikes of staff (MH-21), gets no more missing-hiker alerts (MH-24), and frees its time for another hike of the same hiker. Following the course clarification on MH-22, completing a hike before it starts cancels it.

MH-22 also gives every hike of the hiker a status, so My hikes shows which hikes are planned, in progress, completed or cancelled, and reminds the hiker when a hike is past its expected return time. Staff cannot complete a hike, and a completed or cancelled hike cannot be reopened.

## Rules

The story and the course clarification on MH-22 set these rules:

- **Only the hiker:** the story is written for the hiker, so only the hiker who registered the hike can complete it. An overdue hike stays in the staff list (MH-21) until the hiker marks it.
- **Before the start means cancelled:** a hike completed before its departure is cancelled.

The application adds these rules:

- **Any time:** a hike can be completed before it starts, while it is in progress, or after its expected return time. There is no time limit.
- **Once and final:** `completedAt` is set once, with the database clock. A hike that is already completed or cancelled is refused with `409`, so the first time is kept. A closed hike cannot be reopened, changed or deleted, and its party cannot be changed any more (MH-23).
- **Status:** each hike returned to the hiker has a `status` computed with the database clock: `planned` (not completed and not started), `in_progress` (not completed and started, also when late), `completed` (completed at or after the departure) and `cancelled` (completed before the departure).
- **Overdue reminder:** `overdue` is `true` when the hike is in progress and its expected return time has passed, the same rule as MH-21, so the page never compares times with the browser clock to decide it.
- **Overlap (MH-20):** a completed hike counts in the overlap check only until it was completed, and a cancelled hike not at all, so the hiker can register another hike in the time that was freed.
- **Return alert (MH-24):** when a hiker who was already considered missing completes the hike, the alert job sends staff and wardens a return alert within one minute. The completion request does not wait for it.

## Actors and access control

- Hiker (logged in): completes or cancels their own hikes only. Another hiker's hike answers `404 HIKE_NOT_FOUND`, like a hike that does not exist, so hike ids of other hikers are not revealed.
- Staff (`employee` and `warden`): `403 FORBIDDEN_ROLE`.
- Full hikers created by staff (MH-07) with a temporary password: `403 PASSWORD_CHANGE_REQUIRED` until they change it.
- Temporary hikers (MH-07) cannot log in, so they have no hikes to complete.

## API contract

| API | Access | Purpose |
| --- | --- | --- |
| `POST /api/v1/hikes/:id/complete` | hiker | Mark one of the hiker's hikes as completed, or cancel it before its departure |
| `GET /api/v1/me/hikes` | hiker | The hiker's hikes, each with `completedAt`, `status` and `overdue` (MH-20 + MH-22) |
| `POST /api/v1/hikes` | hiker | Register a hike; the answer also has the three fields (MH-20 + MH-22) |

`POST /api/v1/hikes/:id/complete` has no body and answers `200` with the hike in the same format as `GET /api/v1/me/hikes`, party included. It answers `400 INVALID_INPUT` when `id` is not a positive integer, `404 HIKE_NOT_FOUND` for an unknown hike or another hiker's hike, and `409 HIKE_ALREADY_COMPLETED` for a hike already completed or cancelled. Full formats and errors are in the [API documentation](../api.md#mh-22--confirm-safe-arrival).

## Data model and concurrency

MH-22 adds the nullable `hike.completed_at` column; see [database.md](../database.md#18-hike). No status column is stored: `status` and `overdue` are computed in SQL from `departure_at`, `expected_return_at`, `completed_at` and `now()`, so they are always consistent with the database clock.

- **Single update:** the completion is one `UPDATE hike SET completed_at = now() WHERE id = $1 AND hiker_id = $2 AND completed_at IS NULL RETURNING ...`. Two requests sent at the same time cannot both complete the hike: the second waits for the row lock of the first, then updates no row and gets `409`.
- **404 or 409:** when the update changes no row, a second query checks whether the hike exists for this hiker, to tell `404` (not found or not theirs) from `409` (already closed).
- **Overlap rule:** the MH-20 overlap check uses the interval `[departure_at, LEAST(expected_return_at, completed_at))`, which is empty for a cancelled hike. Completing a hike only shortens its interval, so it does not need the per-hiker advisory lock of MH-20: at worst a registration running at the same moment still sees the old interval and is refused, and the hiker can send it again.
- **Party change (MH-23):** the party change locks the hike row with `SELECT ... FOR UPDATE` and refuses a completed hike, so a completion and a party change of the same hike run one after the other, and a closed hike is never changed.

## Frontend behavior

**My hikes** (`/my-hikes`) shows the status of each hike as a badge: **Planned**, **In progress**, **Completed** or **Cancelled**, as returned by the API.

- **Actions:** a planned hike has a **Cancel hike** button; a hike in progress has a **Mark as completed** button. Completed and cancelled hikes have no buttons and a grey card, and show "Completed on …" or "Cancelled on …" with the saved time in hut time (Europe/Rome).
- **Overdue reminder:** when the API marks a hike as `overdue`, its card has an amber border and the notice "This hike is past its expected return time. Please mark it as completed once you are safely back so the hut knows no follow-up action is required."
- **Confirmation:** both buttons open a confirmation dialog. "Cancel planned hike?" says that the hike has not started yet and will be cancelled, with **Cancel hike** and **Keep hike**. "Mark hike as completed?" asks the hiker to confirm the safe return, with **Mark as completed** and **Not yet**. Both say that the action cannot be undone. The focus starts on the safe button, so Enter or Escape never confirms by mistake, and the buttons are disabled while the request runs ("Cancelling hike…", "Marking as completed…").
- **Result:** the card is updated with the hike returned by the API and says "Hike marked as safely completed." or "Planned hike cancelled.". The list is not loaded again, and a background reload that arrives later cannot bring back the open state.
- **Started meanwhile:** if the departure has passed while the page was open, **Cancel hike** does not send a cancellation. The card switches to in progress, says "This hike has already started and can no longer be cancelled. If you have safely returned, mark it as completed.", and offers **Mark as completed**.
- **Errors:** a `409` (already closed, for example from another tab) or a `404` is explained on the card, and the list is loaded again to show the saved state. A network or server error is explained on the card, the hike stays open, and the hiker can try again. A `401` closes the dialog and sends the hiker to the login page without showing a success; a required password change sends the hiker to the password page.

The design prototype ([flow 17](../../App/figmaPrototype/flows/17-mh22-confirm-safe-arrival.md)) names the button **I'm back** and shows the result on a separate screen. The application uses **Mark as completed**, matching the API and the overdue reminder, and shows the result on the hike card.

## Implementation

- Routes/controller: `App/backend/src/routes/hike.routes.js`, `App/backend/src/controllers/hike.controller.js` (`completeHike`)
- Business logic and persistence: `App/backend/src/services/hike.service.js` (`completeHike`, id validation and errors), `App/backend/src/database/hike.repository.js` (`COMPLETE_HIKE_QUERY`, `HIKE_STATE_COLUMNS` for `status` and `overdue`, the overlap interval)
- Schema: `hike.completed_at` in `App/docker/postgres/schema.sql`
- UI: `App/frontend/src/pages/MyHikes.jsx`; `App/frontend/src/components/common/ConfirmDialog.jsx`; the completion line in `App/frontend/src/components/hike/HikeDetails.jsx`
- Helpers and API call: `hikeStatus` and `isHikeOverdue` in `App/frontend/src/utils/hikeFormat.js`, `describeCompleteHikeError` in `App/frontend/src/utils/hikeErrors.js`, `completeHike` in `App/frontend/src/services/hikeApi.js`
- API reference: [API documentation](../api.md#mh-22--confirm-safe-arrival)

## Verification

- The backend tests cover the completion of an active hike and a second completion refused with `409`, the cancellation of a planned hike and a new hike registered in the freed time, the party kept in the answer, access control (`401`, staff `403`, another hiker's hike `404`, invalid id `400`, temporary password `403`), and the `status` and `overdue` fields: [end-to-end tests](../../App/backend/tests/e2e/hike_test.js), [repository and service tests](../../App/backend/tests/integration/repository_and_service/hike_test.js), [service and controller tests](../../App/backend/tests/integration/service_and_controller/hike_test.js), and the unit tests of the hike controller, service and repository under `App/backend/tests/unit/`.
- The frontend tests cover the buttons offered before and after the departure, the overdue reminder, a cancellation refused because the hike has started, the `409` from another tab, the `404`, a network failure followed by a successful retry, the expired session and the temporary password: [integration tests](../../App/frontend/tests/integration/hikes/ConfirmSafeArrival.test.jsx), [My hikes tests](../../App/frontend/tests/unit/pages/MyHikesComplete.test.jsx), and unit tests of the completion line, the status helpers, the API client and the error messages under `App/frontend/tests/unit/`.
- The test commands and results for the integrated story are recorded in the [testing guide](../testing.md#latest-validation).
