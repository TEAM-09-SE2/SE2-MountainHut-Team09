# MH-11 - View meal details

- **Business value:** 935
- **Requirement source:** MH-11 (shared course requirements)

## Purpose and scope

Any user, logged in or not, sees the meal slots of a day with their times, seat availability and menu, so they can choose a slot before checking availability (MH-04) and booking (MH-01). The menus are the ones staff write in [MH-10](MH-10-define-menus.md).

Reading the meal details does not reserve or hold seats. Booking still follows the existing flow, which requires a login.

## Rules

- **Public:** the page and the API need no login.
- **One menu per slot:** each slot shows its own menu. A slot without a menu shows "Menu not available yet" and never borrows the menu of another slot.
- **Same formatting as MH-10:** bold, italic, lists and sub-items. Raw HTML is shown as text, never interpreted.
- **Hut time:** dates and times are in hut local time (Europe/Rome).
- **Status of a slot:** the status comes from `bookable` and `freeSeats`, in this order:
  - **Booking closed:** `bookable` is `false`, because the slot starts in less than 2 hours, has started or has ended. The card says which of these applies.
  - **Full:** no free seats.
  - **Few seats left:** 5 free seats or fewer (`FEW_SEATS_THRESHOLD`).
  - **Available:** otherwise.

  Each status has an icon and a text label as well as a color, so it does not depend on color alone.

## API contract

There is no new endpoint. MH-11 adds the `menu` field to the public `GET /api/v1/slots?date=YYYY-MM-DD` of MH-01: for each slot it returns `id`, `startAt`, `endAt`, `totalSeats`, `freeSeats`, `bookable` and `menu` (`null` when staff have not written one). Adding a field is backward compatible, so the endpoint stays in `/api/v1`. An invalid or missing date gets `400 INVALID_DATE`. Full formats are in the [API documentation](../api.md#mh-11--view-meal-details).

## Data model

MH-11 only reads the `slot.menu` column written by MH-10; see [database.md](../database.md). It adds no table, column or lock.

## Frontend behavior

The **Meals & menus** page (`/meals`) is reached from the home page and from the navbar for visitors and hikers. The route itself is public, so staff can open it too.

- **Day:** a date picker, today in hut time by default. The day is kept in the URL (`?date=YYYY-MM-DD`); an invalid date in the URL falls back to today. "Back to today" appears when another day is selected.
- **Slots:** one card per slot, ordered by start time, with the time range, the free seats, the status label and the menu.
- **Actions:** "Check availability & book" opens `/availability` with the date and the start time already filled in, so the user only chooses the party size. Closed or full slots show "Check availability" and a "Not bookable" label.
- **Empty day:** "No meal slots scheduled for this date", with a "Change date" button that focuses the date picker.
- **Loading and errors:** a loading message while the day loads. An error is never replaced by an empty list: it shows the server message, or a connection message, with "Retry". When the day changes quickly, only the answer for the last selected day is shown.
- **Layout:** on small screens the date and the slots come first and the information panel after them.

## Implementation

- API: `App/backend/src/routes/slot.routes.js`, `App/backend/src/controllers/slot.controller.js`, `findSlotsByDate` in `App/backend/src/database/slot.repository.js`
- UI: `App/frontend/src/pages/MealDetails.jsx`, route `/meals` in `App/frontend/src/App.jsx`, links in `App/frontend/src/components/common/Navbar.jsx` and `App/frontend/src/pages/Home.jsx`
- Menu rendering: `App/frontend/src/components/menu/MenuMarkdown.jsx` and `App/frontend/src/utils/menuFormat.js` (shared with MH-10)
- API call: `fetchSlotsByDate` in `App/frontend/src/services/reservationApi.js`

## Verification

- Backend: the unit, integration and end-to-end tests check `menu` in `GET /api/v1/slots` (text and `null`), an empty day, `400 INVALID_DATE`, and public access for visitors and hikers. [Controller unit tests](../../App/backend/tests/unit/controllers/slot.controller_test.js), [repository unit tests](../../App/backend/tests/unit/repositories/slot.repository_test.js), [integration tests](../../App/backend/tests/integration/service_and_controller/slot_test.js), [end-to-end tests](../../App/backend/tests/e2e/slot_test.js)
- Frontend: the unit and integration tests cover the date in the URL, the statuses, menus with and without formatting, raw HTML shown as text, the empty day, errors with "Retry", answers that arrive late, and the link to the availability check. [Page unit tests](../../App/frontend/tests/unit/pages/MealDetails.test.jsx), [integration tests](../../App/frontend/tests/integration/meals/MealDetails.test.jsx)
- The test commands and results are recorded in the [testing guide](../testing.md#latest-validation).
