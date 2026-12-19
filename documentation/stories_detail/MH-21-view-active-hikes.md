# MH-21 - View active hikes

- **Business value:** 932
- **Requirement source:** MH-21 (shared course requirements)

## User story

As an employee, I want to see all hikers who are currently registered as being on a hike, so that I can monitor their expected return times.

## Purpose and scope

Employees and the warden see every hike registered with MH-20 that has started and has not been marked as completed with MH-22. For each hike they see the hiker, their phone, the party size, the destination and the times, and whether the hiker is in progress, late or missing. The page refreshes itself every minute, so staff can keep it open at the desk.

The list is read-only: staff cannot complete, change or delete a hike. Only the hiker marks a hike as completed (MH-22). The missing-hiker alerts are MH-24, which links its pop-ups to this page. Giving the warden the emergency contact, the notes and the party members of an overdue hike, for the rescue services, is MH-25, so MH-21 does not show them.

## Rules

- **Active hike:** a hike is active when `departureAt <= now` and it has not been completed or cancelled (MH-22). A planned hike appears at its departure time and leaves the list when the hiker completes it.
- **Late:** `overdue` is `true` from the exact instant of `expectedReturnAt`. An overdue hike stays in the list, because it is exactly the case staff must notice.
- **Missing:** `missing` is `true` from 2 hours after `expectedReturnAt`, the threshold of MH-24. The threshold is one constant, `MISSING_AFTER_HOURS` in `App/backend/src/utils/hikeRules.js`, shared by MH-21 and the MH-24 alert job.
- **Server clock:** the API computes `overdue` and `missing` with the database clock each time the list is read, so no scheduled job or stored status is needed, and a wrong browser clock cannot change the state of a hike.
- **Order:** earliest `expectedReturnAt` first, then `id`, so the hikes that should be back first, and the late ones, are at the top, and the order does not change between two refreshes.
- **Personal data:** the API returns only the hiker's name and phone, and the party size (MH-23). The email, emergency contact, notes and party members are not returned (MH-25).

## Actors and access control

- Staff (`employee` and `warden`, logged in with their password changed): open `/staff/hikes` and call `GET /api/v1/staff/hikes/active`.
- Hikers (`hiker`): `403 FORBIDDEN_ROLE` on the API. The frontend route is guarded for staff, and the navbar shows the **Active hikes** link only to staff.
- Unauthenticated users: `401 NOT_AUTHENTICATED`. Users with `must_change_password = true`: `403 PASSWORD_CHANGE_REQUIRED`, and the frontend sends them to the password change before the list is read.

## API contract

| API | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/staff/hikes/active` | staff (`employee`, `warden`) | The hikes in progress of all hikers, earliest expected return first |

The endpoint takes no parameters and answers `200` with a JSON array, empty when no hiker is out. Each item has `id`, `destination`, `route`, `passagePoints`, `departureAt`, `expectedReturnAt`, `overdue`, `missing`, `partySize` (`null` when not given) and `hiker` (`id`, `firstName`, `lastName`, `phone`). Full formats and errors are in the [API documentation](../api.md#mh-21--view-active-hikes).

## Data model and concurrency

MH-21 adds no table or column. It reads `hike` and joins `app_user` on `hiker_id`; see [database.md](../database.md#18-hike).

- **Query:** one statement selects the hikes with `departure_at <= now()` and `completed_at IS NULL`, computes `expected_return_at <= now()` as `overdue` and `expected_return_at + make_interval(hours => 2) <= now()` as `missing`, and orders them by `expected_return_at, id`. The 2 hours are passed as a parameter from `MISSING_AFTER_HOURS`.
- **No locks:** MH-21 only reads, so it never waits for a hike registration (MH-20), a party change (MH-23) or a completion (MH-22). A hike completed right after the read leaves the list at the next refresh.
- **Mapping:** the repository builds the response field by field, so a column added to the query by mistake, such as the email or the password hash, never reaches the client.

## Frontend behavior

**Active hikes** (`/staff/hikes`) is reached from the staff navbar, from the **Active hikes** card on the staff home page, and from the **Open active hikes** link of the MH-24 pop-up.

- **Summary:** a row of totals above the list: the active hikes, the people out, the late hikes and the missing ones. A hike without a party size counts as one person, and the total then says "At least". A missing hike is not counted among the late ones.
- **Cards:** one card per hike, in the API order. Each card shows the hiker's name, their phone as a `tel:` link ("Phone not given" otherwise), the party size ("Party size not given" otherwise), the destination, the departure and the expected return in hut time (Europe/Rome), and a badge: **In progress**, **Late · 50 min**, or **Missing · 2 h 40 min**. The state is always written in the badge and the card colour is an extra cue. **Route and passage points** opens the route and the numbered passage points inside the card, and stays open across refreshes.
- **How late:** the delay is computed from the time the list was read. It never contradicts the server: a hike marked `missing` always shows at least 2 h, and a hike that is only late shows less than 2 h.
- **Automatic refresh:** the page reads the list again every minute without a reload, and shows "Last updated at" with the time of the last successful read. The automatic refresh is silent and does not hide the list while it runs.
- **Refresh:** the **Refresh** button reads the list at once. While the request runs the button is `aria-disabled` and its icon spins; when the list arrives, an "Updated" status is announced for 2 seconds. Each new request cancels the one still pending with an `AbortController`, so an automatic refresh that overtakes a manual one ends it at once and **Refresh** can be used again. An answer that arrives after a newer one is ignored, and leaving the page cancels the pending request.
- **States:** "Loading the active hikes…" until the first answer, and "No active hikes" with an explanation when no hiker is out. After a failed refresh, the last list stays on the page with "The list below may be out of date." and **Retry**, which replaces **Refresh** and takes the keyboard focus.
- **Session changes:** a `401` sends the user to the login page and a required password change to the password page. A `403 FORBIDDEN_ROLE`, for example after the role of the account was changed, removes the hikers' data from the page at once and reads the user again, so the route guard leaves the page.
- **Navbar:** with Active hikes and Occupancy (MH-12), staff have up to eight links. They are shown in the navbar from 1280 px, where they fit on one line; on smaller screens staff use the menu button, which lists the same links. Hikers keep the desktop links from 1024 px.

The design prototype ([flow 16](../../App/figmaPrototype/flows/16-mh21-view-active-hikes.md)) has a detail panel with the hiker's email, emergency contact and party members. The application leaves those details to MH-25, as the API does, and shows the route and passage points inside the card instead.

## Implementation

- Routes/controller: `App/backend/src/routes/staff.routes.js`, `App/backend/src/controllers/hike.controller.js` (`getActiveHikes`)
- Business logic and persistence: `App/backend/src/services/hike.service.js` (`getActiveHikes`), `App/backend/src/database/hike.repository.js` (`findActiveHikes`, `mapActiveHike`)
- Shared rule: `App/backend/src/utils/hikeRules.js` (`MISSING_AFTER_HOURS`)
- UI page and navigation: `App/frontend/src/pages/StaffActiveHikes.jsx`, `App/frontend/src/pages/StaffHome.jsx`, `App/frontend/src/components/common/Navbar.jsx`, `App/frontend/src/App.jsx`
- Components: `App/frontend/src/components/hike/ActiveHikeCard.jsx`, `App/frontend/src/components/hike/ActiveHikesSummary.jsx`, `HikeRoute` in `App/frontend/src/components/hike/HikeDetails.jsx`
- Helpers and API call: `activeHikeStatus`, `lateLabel` and `formatShortHikeDateTime` in `App/frontend/src/utils/hikeFormat.js`, `describeActiveHikesError` in `App/frontend/src/utils/hikeErrors.js`, `fetchActiveHikes` in `App/frontend/src/services/hikeApi.js`
- API reference: [API documentation](../api.md#mh-21--view-active-hikes)

## Verification

- The backend tests cover access for employees and wardens, `401`, `403 FORBIDDEN_ROLE` for hikers and `403 PASSWORD_CHANGE_REQUIRED`, a hike that appears at its departure and leaves the list when it is completed, the in progress, late and missing flags and their order, and that no private hiker data is returned: [end-to-end tests](../../App/backend/tests/e2e/hike_test.js), [service and controller tests](../../App/backend/tests/integration/service_and_controller/hike_test.js), and the unit tests of the hike controller, service and repository under `App/backend/tests/unit/`.
- The frontend integration tests run the real app with mocked HTTP. They cover the navbar link for staff only, the password change before the list is read, the request format, the `401`, `403` and `5xx` answers, the network error, the refresh every minute, a slow answer that arrives after a newer one, leaving the page, and a manual refresh overtaken by an automatic one: [page tests](../../App/frontend/tests/integration/hikes/StaffActiveHikes.test.jsx), [API client tests](../../App/frontend/tests/integration/api/ActiveHikes.test.jsx), [routing tests](../../App/frontend/tests/integration/routing/ActiveHikes.test.jsx). Unit tests cover the card, the summary, the page, the delay label and the error messages.
- The test commands and results for the integrated story are recorded in the [testing guide](../testing.md#latest-validation).
