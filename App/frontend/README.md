# Frontend

React app built with Vite. Pages that read data need the Express API and PostgreSQL.

This guide covers only the frontend details. To start the backend and the frontend and to run the tests, see the [main README](../../README.md#running-the-frontend). For the supported flows, see the [implementation status](../../documentation/implementation-status.md).

## API origin

Every API client builds its URLs from `API_ORIGIN` in `src/api/apiOrigin.js`, which reads `VITE_API_ORIGIN` at build time and defaults to `http://localhost:4000`. Changing the backend `PORT` or `CLIENT_URL` does not change it: set `VITE_API_ORIGIN` as well. The Docker image builds with an empty `VITE_API_ORIGIN`, so the browser calls `/api/v1` on the same server that serves the page. Requests send the session cookie.

## Pages and access

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Hiker home, or the staff home (`StaffHome`) for employees and wardens |
| `/login`, `/register` | Public | Sign in and register a hiker |
| `/forgot-password`, `/reset-password?token=...` | Public, inside the password-change gate | Request a recovery email and set a password using its token |
| `/change-password` | Authenticated, outside the gate | Change the current password, including a mandatory first change |
| `/availability` | Public | Advisory seat availability (MH-04) |
| `/meals?date=` | Public | Meal slots of a day with their free seats, status and menus, and a link to the availability check (MH-11) |
| `/book-table` | Hiker | Web booking with party requirements (MH-01/MH-05) |
| `/my-bookings`, `/my-bookings/:id/change` | Hiker | Current and upcoming bookings, changes and cancellations (MH-06/MH-08) |
| `/my-hikes`, `/my-hikes/new` | Hiker | Registered hikes and their party, completion and cancellation, and the form to register a hike (MH-20/MH-22/MH-23) |
| `/staff/slots`, `/staff/slots?mode=copy` | Employee or warden | Create slots and table layouts (MH-02) in the "Edit a day" tab; copy a week into 1 to 12 future weeks (MH-09) in the "Copy a week" tab |
| `/staff/bookings?date=&slot=` | Employee or warden | Filter bookings by day, slot, and status, and see when and by whom a booking was cancelled (MH-05/MH-07/MH-08) |
| `/staff/reserve` | Employee or warden | Book for an existing, full new, or temporary hiker (MH-07) |
| `/staff/menus?date=&slot=` | Employee or warden | Write, reuse, and remove the menu of each slot until it starts (MH-10) |
| `/staff/occupancy?view=&date=&slot=` | Employee or warden | Booked and free seats by slot and table for a week or day, with a daily total (MH-12) |
| `/staff/hikes` | Employee or warden | Hikers who are out, with in progress, late and missing badges, refreshed every minute (MH-21) |
| `/staff/employees` | Warden | List and create employee accounts |

Any other path redirects to `/`. `AuthProvider` (`context/AuthContext.jsx`) stores the login result and loads `/auth/me` on startup; both return `mustChangePassword`. `ProtectedRoute` checks the session and the allowed roles. `PasswordChangeGate` redirects users with a temporary password to `/change-password`, where they can also sign out. `components/alerts/HikeAlerts.jsx` is mounted once in `App.jsx`, so the staff alert pop-ups (MH-24) appear over every page.

`components/common/Navbar.jsx` shows the hiker links from 1024 px (`lg`). Staff have up to eight links (seven for employees, eight for the warden), so they are shown in the navbar only from 1280 px (`xl`); below that, staff use the menu button, which lists the same links.

## API clients

| Module | Calls |
| --- | --- |
| `services/authApi.js` | Authentication, password change, and password recovery |
| `services/reservationApi.js` | Public slot list with menus (MH-11), web and staff booking, hiker search, booking lists, changes, and hiker cancellations |
| `api/slotsApi.js`, `api/index.js` | Slot capacity page: slots, slot creation, and week copy (MH-02/MH-09) |
| `services/menuApi.js` | Slot with its menu, saving or removing a menu, previous menus (MH-10) |
| `services/occupancyApi.js` | Occupancy of a period (MH-12) |
| `services/hikeApi.js` | Predefined hikes, hike registration, the hiker's hikes, party changes, completion, and the staff active hikes (MH-20 to MH-23) |
| `services/hikeAlertApi.js` | Staff alerts for the pop-ups (MH-24) |
| `services/staffApi.js` | Employee accounts |
| `services/availabilityApi.js` | Public availability |

Shared components: `components/common/ModalDialog.jsx` (focus kept inside, page behind locked) and `ConfirmDialog.jsx` built on it; `hooks/useModalDialog.js`, the same behavior for `components/hike/ConfirmDialog.jsx` and `components/booking/CancelBookingDialog.jsx`; `RequirementsEditor`, `RequirementsList` and `utils/bookingFormat.js` for party requirements and hut-time formatting; `components/menu/MenuMarkdown.jsx` and `utils/menuFormat.js`, which render menus as text only, never as HTML.

## Further reading

- [Technical guides](../../README.md#current-implementation) of each story (MH-01 to MH-24), with the pages, components and hooks of each one.
- [API documentation](../../documentation/api.md) and [architecture](../../documentation/architecture-diagram.md).
- [Testing guide](../../documentation/testing.md#latest-validation) for Vitest, the production build, and the browser checks.
