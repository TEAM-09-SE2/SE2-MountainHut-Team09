# Frontend

React app built with Vite. API-backed pages require the Express API and PostgreSQL.

The frontend includes the MH-07 staff booking wizard and password recovery, MH-08 cancellation by the hiker, the MH-09 copy-week flow on the slot capacity page, the MH-10 staff menus page, the MH-11 public meals page, the MH-12 staff occupancy page, the MH-20 hike registration pages, the MH-21 staff active hikes page, the MH-22 completion and cancellation of a hike in My hikes, the MH-23 party of a hike, and the MH-24 missing-hiker pop-ups for staff.

Run these commands in `App/frontend`.

```powershell
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
npm.cmd test             # Vitest, single run
npm.cmd run test:watch   # Vitest, runs again on every change
npm.cmd run build        # Vite production bundle in dist/
```

Start the API on port `4000` before using the [local frontend](http://localhost:5173). The app sends authenticated requests to `http://localhost:4000/api/v1` with session cookies. To view the built bundle, stop the Vite dev server, run `npm.cmd run build`, then run `npm.cmd run preview -- --host 127.0.0.1 --port 5173 --strictPort` to keep the same origin.

Every API client builds its URLs from `API_ORIGIN` in `src/api/apiOrigin.js`, which reads `VITE_API_ORIGIN` at build time and defaults to `http://localhost:4000`. Changing the backend `PORT` or `CLIENT_URL` does not change it: set `VITE_API_ORIGIN` as well. The Docker image builds with an empty `VITE_API_ORIGIN`, so the browser calls `/api/v1` on the same server that serves the page. Set backend `CLIENT_URL` to the browser origin for CORS and password-reset links. On PowerShell use `npm.cmd` if `npm.ps1` is blocked.

## Pages and access

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Hiker/staff home content selected by the current session |
| `/login`, `/register` | Public | Sign in and register a hiker |
| `/forgot-password`, `/reset-password?token=...` | Public, inside the password-change gate | Request a recovery email and set a password using its token |
| `/change-password` | Authenticated, outside the gate | Change the current password, including a mandatory first change |
| `/availability` | Public | Advisory seat availability (MH-04) |
| `/meals?date=` | Public | Meal slots of a day with their free seats, status and menus, and a link to the availability check (MH-11) |
| `/book-table` | Hiker | Web booking with party requirements (MH-01/MH-05) |
| `/my-bookings`, `/my-bookings/:id/change` | Hiker | Current and upcoming bookings, changes and cancellations (MH-06/MH-08) |
| `/my-hikes`, `/my-hikes/new` | Hiker | Registered hikes with their status, and the form to register a hike, typed or from a predefined hike (MH-20); cancel a planned hike or mark a hike in progress as completed, with a reminder on a late hike (MH-22); the optional party of a hike, entered with the hike and changeable from My hikes until the departure (MH-23) |
| `/staff/slots`, `/staff/slots?mode=copy` | Employee or warden | Create slots and table layouts (MH-02) in the "Edit a day" tab; copy a week into 1 to 12 future weeks (MH-09) in the "Copy a week" tab |
| `/staff/bookings?date=&slot=` | Employee or warden | Filter bookings by day, slot, and status, and see when and by whom a booking was cancelled (MH-05/MH-07/MH-08) |
| `/staff/reserve` | Employee or warden | Book for an existing, full new, or temporary hiker (MH-07) |
| `/staff/menus?date=&slot=` | Employee or warden | Write, reuse, and remove the menu of each slot until it starts (MH-10) |
| `/staff/occupancy?view=&date=&slot=` | Employee or warden | Booked and free seats by slot and table for a week or day, with a daily total (MH-12) |
| `/staff/hikes` | Employee or warden | Hikers who are out, earliest expected return first, with in progress, late and missing badges, refreshed every minute and with **Refresh** (MH-21) |
| `/staff/employees` | Warden | List and create employee accounts |

`AuthProvider` stores login results and loads `/auth/me` on startup. Both endpoints return `mustChangePassword`. `ProtectedRoute` checks the session and allowed roles. `PasswordChangeGate` redirects users with a temporary password to `/change-password`, where they can also sign out.

Both booking lists offer a confirmation dialog when the API marks a booking as cancellable.

`components/common/Navbar.jsx` shows the hiker links from 1024 px. Staff have up to eight links (seven for employees, eight for the warden), so they are shown in the navbar only from 1280 px (`xl`), where they fit on one line; below that, staff use the menu button, which lists the same links.

## MH-07 interactions

`StaffReserve` has hiker selection, slot/party/requirements, review, and result steps. Quick entry creates a guest without login credentials. Search uses a debounced request and aborts obsolete requests. A full new account shows its temporary password once on the result screen, with a copy action; staff must give it to the hiker. Resetting the wizard reloads slot capacity. Capacity/slot conflicts return the user to slot selection and refresh the options.

`ForgotPasswordPage` gives the same success message for a valid request whether or not the email belongs to an account. A successful request does not guarantee email delivery. `ResetPasswordPage` reads the token from the query string and submits matching passwords of at least eight characters; invalid/expired tokens offer a new recovery request. After a successful reset, the user follows the sign-in link. A logged-in user forced to change their password must log out before using recovery pages while the current gate remains in place.

## MH-21 active hikes

`pages/StaffActiveHikes.jsx` reads `GET /api/v1/staff/hikes/active` when it opens and then every minute, and the **Refresh** button reads it at once. Each read cancels the one still pending with an `AbortController` (`fetchActiveHikes({ signal })`), also when the page is left, and an answer older than the one shown is ignored; so an automatic refresh that overtakes a manual one ends it and **Refresh** is available again. "Last updated at" shows the time of the last successful read. After a failed refresh the last list stays, marked as possibly out of date, with **Retry**.

- `components/hike/ActiveHikesSummary.jsx` shows the totals: active hikes, people out ("At least" when a party size is missing), late hikes and missing hikes.
- `components/hike/ActiveHikeCard.jsx` shows one hike: hiker, phone as a `tel:` link, party size, destination, departure and expected return in hut time, and the **In progress**, **Late** or **Missing** badge with the delay; **Route and passage points** expands the route inside the card.
- `activeHikeStatus` and `lateLabel` in `utils/hikeFormat.js` take the state from the API flags, so the badge never contradicts the server; `describeActiveHikesError` in `utils/hikeErrors.js` explains the errors.

## MH-22 safe arrival

In `pages/MyHikes.jsx` each hike shows the status returned by the API (`hikeStatus`). A planned hike has **Cancel hike** and a hike in progress **Mark as completed**; both open a `ConfirmDialog` with the focus on the safe button, call `completeHike` and update the card with the hike returned. A hike that started while the page was open is not cancelled: the card switches to in progress. A late hike (`isHikeOverdue`) has an amber border and a reminder to mark it as completed. A `409` or `404` reloads the list; `describeCompleteHikeError` in `utils/hikeErrors.js` explains the errors.

## MH-24 missing hiker alerts

`components/alerts/HikeAlerts.jsx` is mounted once in `App.jsx`, so the alerts pop up over every page. While an employee or the warden is logged in (and has no temporary password to change), `hooks/useHikeAlerts.js` calls `GET /api/v1/staff/hike-alerts` (`services/hikeAlertApi.js`) at once and then every minute. Hikers never call it.

- Each alert is shown once per browser and staff member: an alert counts as shown when its pop-up appears, and `utils/seenHikeAlerts.js` keeps the ids in `localStorage` (`mountainhut.hikeAlerts.seen.<user id>`), so a reload, another page or another tab does not show it again. Ids that can no longer come back are forgotten.
- Several new alerts are shown one after the other ("1 of 2"), the missing ones first. A waiting alert that is no longer in the answer is dropped: a newer hourly alert of the same hike replaces it, or the hiker came back (the return alert follows). A hidden tab keeps its alerts until it is visible.
- `HikeAlertDialog` has two looks. A missing alert (red) shows the hiker and their phone, the party size, the hike (destination, route, passage points, departure, expected return), how many hours late it is ("At least 6 hours late" for the last alert, with the expected return time) and a link to the active hikes page (`/staff/hikes`, MH-21). A return alert (green) says that the hiker is back and no follow-up action is required, with the time the hike was completed. The focus starts on the title; Escape acknowledges; a click outside does nothing (`ModalDialog` prop `closeOnOutsideClick`).
- A 401 signs the user out in the app; a network or server error is retried at the next check. `utils/hikeAlertFormat.js` holds the labels and the hut-time formatting.

## API clients and components

- `src/services/authApi.js`: authentication, ordinary password change, and password recovery.
- `src/services/reservationApi.js` handles slots (with their menus, used by the public `/meals` page of MH-11), web and staff booking, hiker search, staff lists, changes, and hiker cancellations.
- `src/services/staffApi.js` lists and creates employee accounts.
- `src/services/menuApi.js` reads a slot with its menu, saves or removes a menu, and lists previous menus (MH-10).
- `src/services/hikeApi.js` lists the predefined hikes, registers a hike and lists the hiker's hikes (MH-20), reads the staff active hikes with an optional `AbortSignal` (`fetchActiveHikes`, MH-21), completes or cancels a hike (`completeHike`, MH-22), and replaces the party of a hike (MH-23).
- `src/services/hikeAlertApi.js` reads the staff alerts for the pop-ups (MH-24).
- `src/services/occupancyApi.js` reads the occupancy of a period (MH-12); `hooks/useOccupancy.js` aborts older requests and never keeps old numbers after a failure; `utils/occupancy.js` holds the statuses and the week grid; the page parts are in `components/occupancy/`.
- `src/services/availabilityApi.js`: public availability queries.
- `src/api/index.js`: real/mock slot-capacity adapter selected by `VITE_USE_MOCK`.
- `RequirementsEditor`, `RequirementsList`, and `utils/bookingFormat.js`: shared requirement entry, display, validation, and hut-time formatting.
- `components/menu/MenuMarkdown.jsx` and `utils/menuFormat.js`: the menu formatting (bold, italic, lists and sub-items) rendered as text only, never as HTML; the staff Menus page (MH-10) and the public Meals & menus page (MH-11) both use them. `MenuEditor` adds the formatting buttons, `PreviousMenusDialog` the reuse dialog.
- `components/common/ModalDialog.jsx` and `ConfirmDialog.jsx`: a modal dialog that keeps the focus inside and locks the page behind, and a confirmation built on it.
- `components/hike/` and `utils/hikeFormat.js`: passage point editor, predefined hikes panel, hike details and form rules; `hikeFormat.js` turns a date-time field read as hut time into ISO 8601 with the hut offset (MH-20).
- `components/hike/PartyEditor.jsx`, `hooks/usePartyForm.js` and `utils/partyFormat.js`: the party of a hike (MH-23), on the hike form and in the `EditPartyDialog` of My hikes. The number of people (the hiker included) and the members are optional; members need a number and can be at most that number minus one, with first and last name and an optional phone. `HikeParty` and `PartySummaryPanel` show the party; `utils/partyErrors.js` explains a refused change.
- `hooks/useModalDialog.js`: the modal behavior shared by the hike confirmation dialog and the booking cancellation dialog (focus kept inside, Escape, page behind locked).

## Optional slot mock

The slot capacity page (`/staff/slots`, MH-02) can use fake slot data instead of the database. In PowerShell, set the flag before starting Vite:

```powershell
$env:VITE_USE_MOCK = 'true'
npm run dev
```

The flag fakes slot capacity requests. Sign in still requires the backend. Use the real adapter for browser checks against PostgreSQL.

The tests are in `tests/` (files ending in `.test.js` or `.test.jsx`) and run in jsdom. They mock the API, so they don't need the backend or the database.

See the [testing guide](../../documentation/testing.md#latest-validation) for Vitest, the production build, and Chrome verification. The frontend lint script requires an ESLint installation and configuration.

See the [documentation index](../../documentation/README.md) for all story guides, the [API reference](../../documentation/api.md), and the [architecture](../../documentation/architecture-diagram.md).
