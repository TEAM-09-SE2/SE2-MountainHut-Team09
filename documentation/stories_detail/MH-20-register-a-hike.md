# MH-20 - Register a hike

- **Business value:** 938
- **Requirement source:** MH-20 (shared course requirements)

## User story

As a hiker, I want to register my planned hike before departure, so that the hut has information that can be used if I do not return as expected.

## Purpose and scope

A logged-in hiker records where they are going and when they expect to be back. The hiker types the hike or starts from one of a few predefined hikes, then sees the hikes they have registered.

Showing the active hikes to staff is [MH-21](MH-21-view-active-hikes.md). Marking a hike as safely completed is [MH-22](MH-22-confirm-safe-arrival.md). The party members are [MH-23](MH-23-register-party-members.md). MH-20 does not change or delete a registered hike, and it registers no party members.

## Rules

The course clarifications (shared repository issues 49, 51, 57 and 62) set these rules:

- **Hike information (49):** a destination name, a route as a text description (e.g. "via the Chiaretto lake") and, optionally, intermediate passage points in order (e.g. "Viso Mozzo").
- **Times (51):** the planned departure and the expected return date and time are both required, and the return must be after the departure.
- **Predefined hikes (49, 57):** the hiker can start from a fixed list of predefined hikes, provided with the application. Choosing one copies its destination, route and passage points into the form. The hiker can change them, and the saved hike is a copy. The predefined hikes have no times.
- **No overlaps (62):** a hiker cannot have two hikes whose times overlap; the latest registration is rejected. A hike that starts exactly when another one ends does not overlap. Since MH-22, a completed hike counts only until it was completed, and a cancelled hike not at all.
- **No deadline (62):** there is no cutoff, but the hike must be registered before it begins: the departure must be in the future. Issue 53 says a hike counts as started at its planned departure time.
- **Limits:** destination 1–200 characters, route 1–1000, at most 20 passage points of 1–100 characters each, all counted after trimming.

There is no starting-point field. Issue 64 asks whether the start is always the hut and is still open.

## Actors and access control

- Hiker (logged in): registers hikes for themself and sees only their own hikes.
- Staff (`employee` and `warden`): `403 FORBIDDEN_ROLE` on these APIs. The UI routes are guarded for hikers, and the "My hikes" link is shown only to hikers.
- Temporary hikers (MH-07) cannot log in, so they cannot register a hike.

## API contract

| API | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/predefined-hikes` | hiker | The predefined hikes, ordered by destination |
| `POST /api/v1/hikes` | hiker | Register a hike for the logged-in hiker |
| `GET /api/v1/me/hikes` | hiker | The hiker's registered hikes, latest departure first |

`POST` answers `400 INVALID_INPUT` for invalid fields, `422 DEPARTURE_IN_PAST` when the departure is not in the future, and `409 OVERLAPPING_HIKE` when the hike overlaps another hike of the hiker. Times are sent with an offset and returned in UTC. Full formats and errors are in the [API documentation](../api.md#mh-20--register-a-hike).

## Data model and concurrency

The hikes are in the `hike` table and the predefined hikes in `predefined_hike`; see [database.md](../database.md#18-hike). The passage points are a `TEXT[]` column in both tables. The predefined hikes are inserted by `seed.sql`. A database created only from `schema.sql` has none, and the page then asks the hiker to type the hike.

`POST` runs in one transaction. It first takes an advisory lock for the hiker, so two registrations of the same hiker run one after the other. One statement then checks that `departure_at` is later than `now()` and that no hike of the hiker overlaps, and inserts the row only if both checks pass. So two overlapping hikes sent at the same time cannot both be saved.

## Frontend behavior

**My hikes** (`/my-hikes`) is reached from the "My hikes" link in the navbar.

- **List:** the hiker's hikes, latest departure first. Each card shows the destination, route, numbered passage points, departure, expected return and registration time in hut time (Europe/Rome). Since MH-22, the badge is the `status` returned by the API (**Planned**, **In progress**, **Completed** or **Cancelled**), and the card has the buttons to cancel or complete the hike; see the [MH-22 guide](MH-22-confirm-safe-arrival.md). MH-23 adds the party and **Edit party**.
- **States:** a loading message, an empty state with a "Register a hike" link, and an error with "Retry". A `401` sends the hiker to the login page.

**Register a hike** (`/my-hikes/new`) is reached with "Register a hike" on My hikes.

- **Form:** destination and route with character counters, passage points added and removed one by one (the "Add passage point" button is disabled at 20), and the planned departure and expected return as date-time fields in hut time. Errors appear under a field once the hiker leaves it, and for all fields on "Register hike". The focus then goes to the first wrong field.
- **Proposed hikes:** a panel next to the form (below it on small screens) lists the predefined hikes. "Use this hike" fills the destination, route and passage points and keeps the times. If the form already has content, a dialog asks before replacing it. When the list cannot be loaded or is empty, the panel says so (with "Retry" after an error) and the form stays usable.
- **Times:** the date-time values are read as hut time and sent with the hut offset, `+01:00` in winter and `+02:00` in summer. The page checks that the departure is in the future and the return is after it. The API checks the same rules again.
- **Register:** the button is disabled while the request runs, so a double click sends one request. A `422` is shown under the departure. A `409` is shown above the buttons, and the form keeps the values. A `401` sends the hiker to the login page without a confirmation.
- **Confirmation:** the saved hike as the API returned it, with "See my hikes" and "Register another hike". The form and the confirmation both show a note: registering helps the staff, but it does not guarantee safety or replace rescue procedures.
- **Cancel:** goes back to My hikes. If the form has content, a dialog asks before discarding it.

The design prototype ([flow 14](../../App/figmaPrototype/flows/14-mh20-register-hike.md)) came before issue 51, so it has no times. The page adds them, and shows the predefined hikes in a panel on the same page instead of on a separate screen.

## Implementation

- Routes/controller: `App/backend/src/routes/hike.routes.js`, `App/backend/src/controllers/hike.controller.js`
- Business logic and persistence: `App/backend/src/services/hike.service.js` (validation), `App/backend/src/database/hike.repository.js` (lock, checks and insert)
- Schema and data: `hike` and `predefined_hike` in `App/docker/postgres/schema.sql`; predefined and sample hikes in `App/docker/postgres/seed.sql`
- UI: `App/frontend/src/pages/MyHikes.jsx`, `App/frontend/src/pages/RegisterHike.jsx`; components in `App/frontend/src/components/hike/` (`PassagePointsEditor.jsx`, `PredefinedHikesPanel.jsx`, `HikeDetails.jsx`, `ConfirmDialog.jsx`); dialog behavior in `App/frontend/src/hooks/useModalDialog.js`
- Validation, hut-time conversion and error messages: `App/frontend/src/utils/hikeFormat.js`, `App/frontend/src/utils/hikeErrors.js`
- API calls: `App/frontend/src/services/hikeApi.js`
- API reference: [API documentation](../api.md#mh-20--register-a-hike)

## Verification

- The backend end-to-end and integration tests cover access control, validation, the past departure, overlapping and adjacent hikes, two overlapping hikes sent at the same time, and the order of the lists. [End-to-end tests](../../App/backend/tests/e2e/hike_test.js), [repository and service tests](../../App/backend/tests/integration/repository_and_service/hike_test.js), [service and controller tests](../../App/backend/tests/integration/service_and_controller/hike_test.js)
- The frontend integration tests cover the hiker-only routes, proposed hikes (loading error, empty list, replace confirmation), validation and focus, double submit, the `409` and `401` answers, and Cancel. [Register a hike tests](../../App/frontend/tests/integration/hikes/RegisterHike.test.jsx), [routing tests](../../App/frontend/tests/integration/routing/HikesRouting.test.jsx)
- The test commands and results for the integrated story are recorded in the [testing guide](../testing.md#latest-validation).
