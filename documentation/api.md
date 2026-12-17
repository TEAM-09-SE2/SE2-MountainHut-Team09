# Mountain Hut — API documentation

See the [testing guide](testing.md) for verification commands. Use future slot dates when exercising time-dependent endpoints.

## Story-specific technical guides

- [MH-01 - Book a table](stories_detail/MH-01-book-a-table.md)
- [MH-02 - Define slot capacity](stories_detail/MH-02-define-slot-capacity.md)
- [MH-03 - Receive confirmation](stories_detail/MH-03-receive-confirmation.md)
- [MH-04 - Check availability](stories_detail/MH-04-check-availability.md)
- [MH-05 - Party requirements](stories_detail/MH-05-party-requirements.md)
- [MH-06 - Change a booking](stories_detail/MH-06-change-a-booking.md)
- [MH-07 - Reserve for a hiker](stories_detail/MH-07-reserve-for-a-hiker.md)
- [MH-08 - Cancel a booking](stories_detail/MH-08-cancel-a-booking.md)
- [MH-09 - Repeat a weekly schedule](stories_detail/MH-09-repeat-a-weekly-schedule.md)
- [MH-10 - Define menus](stories_detail/MH-10-define-menus.md)
- [MH-11 - View meal details](stories_detail/MH-11-view-meal-details.md)
- [MH-12 - Monitor occupancy](stories_detail/MH-12-monitor-occupancy.md)
- [MH-20 - Register a hike](stories_detail/MH-20-register-a-hike.md)
- [MH-21 - View active hikes](stories_detail/MH-21-view-active-hikes.md)
- [MH-22 - Confirm safe arrival](stories_detail/MH-22-confirm-safe-arrival.md)
- [MH-23 - Register party members](stories_detail/MH-23-register-party-members.md)
- [MH-24 - Identify overdue hikers](stories_detail/MH-24-identify-overdue-hikers.md)

## 1. API conventions

- `/api/v1` prefix, JSON bodies, ISO 8601 dates. Requests may use any offset (e.g. `2026-11-01T12:00:00+01:00`); responses are always in UTC (e.g. `2026-11-01T11:00:00.000Z`), and the frontend shows them in hut time (Europe/Rome).
- The implemented API uses `/api/v1`. The versioning policy is to put future breaking changes in a new version and keep the previous version until the frontend migrates; this checkout does not implement `/api/v2`. Backward-compatible changes stay in the current version.
- Session authentication with a cookie after login. Public APIs do not require it.
- "Staff" means role `employee` or `warden`.
- Errors handled by the application middleware have the format `{ "error": "CODE", "message": "human-readable text" }`. Unmatched routes use Express's default 404 response, which is not JSON.
- Protected routes load the current user role and temporary-password flag from PostgreSQL; the JWT role claim alone does not authorize access. The JWT cookie lasts one day, is HTTP-only with `SameSite=Lax`, and is secure in production.
- Staff clients use the `/api/v1/staff` prefix.

| HTTP code                 | When it is used                                       |
| ------------------------- | ----------------------------------------------------- |
| 400 Bad Request           | Missing or invalid parameters, malformed JSON, invalid URL path encoding, or a request body that cannot be decompressed |
| 401 Unauthorized          | Login required and the user is not logged in          |
| 403 Forbidden             | Wrong role, or the temporary password must be changed first |
| 404 Not Found             | Slot, booking, hiker or hike does not exist (a hike of another hiker counts as not existing), or no slots in the week to copy |
| 409 Conflict              | Not enough seats or conflict with existing data (e.g. booking cancelled, overlapping hike, hike already completed) |
| 413 Payload Too Large     | Request body exceeds the JSON parser limit (`PAYLOAD_TOO_LARGE`) |
| 415 Unsupported Media Type | Unsupported request charset or content encoding (`UNSUPPORTED_MEDIA_TYPE`) |
| 422 Unprocessable Entity  | Forbidden by a business rule (e.g. less than 2 hours to book, less than 48 hours to change, a hike that has already started) |
| 500 Internal Server Error | Unexpected server or database error                   |

### Authentication API (shared by all stories)

| API                          | Access    | Parameters                                                                                                    | Returns                                                                                                         | Errors                                         |
| ---------------------------- | --------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `POST /api/v1/auth/register` | public    | body: `email`, `password`, `firstName`, `lastName`, `phone`?, `emergencyContactName`?, `emergencyContactPhone`?, `notes`? | `201` `{ id, email, firstName, lastName, phone, emergencyContactName, emergencyContactPhone, notes, role: "hiker" }` | `400 INVALID_INPUT`, `409 EMAIL_ALREADY_USED`  |
| `POST /api/v1/auth/login`    | public    | body: `email`, `password` | `200` `{ id, email, firstName, lastName, role, mustChangePassword }`, sets the cookie | `400 INVALID_INPUT`, `401 INVALID_CREDENTIALS` |
| `POST /api/v1/auth/logout`   | logged in | none                                                                                                          | `204`                                                                                                           | `401 NOT_AUTHENTICATED`                        |
| `GET /api/v1/auth/me`        | logged in | none                                                                                                          | `200` `{ id, email, firstName, lastName, phone, emergencyContactName, emergencyContactPhone, notes, role, mustChangePassword }` | `401 NOT_AUTHENTICATED`                        |
| `PUT /api/v1/auth/password` | logged in | body: `currentPassword`, `newPassword` | `204`, clears `must_change_password` | `400 INVALID_INPUT`, `401 NOT_AUTHENTICATED`, `401 INVALID_CREDENTIALS` |
| `POST /api/v1/auth/password-reset/request` | public | body: `email` | `202` for valid input and successful token persistence, whether or not an account exists; SMTP failure does not change it | `400 INVALID_INPUT`, `500 INTERNAL_ERROR` for unexpected storage failure |
| `POST /api/v1/auth/password-reset/confirm` | public | body: `token`, `newPassword`                                                                    | `204`, password changed                                                                                         | `400 INVALID_INPUT`, `400 INVALID_RESET_TOKEN` |

Registration details:

- Emails are trimmed and lowercased. First and last names are required and trimmed. Registration returns `400 INVALID_INPUT` if an email exceeds 255 characters or a name exceeds 100.
- `phone`, `emergencyContactName`, `emergencyContactPhone` and `notes` are optional. A missing field, `null` or an empty string are all stored as NULL and returned as `null`.
- `emergencyContactName` and `emergencyContactPhone` go together: either both are given or neither is.
- `400 INVALID_INPUT` is also returned when an optional field is not a string, `emergencyContactName` is longer than 100 characters, `emergencyContactPhone` is not a valid phone number (same rule as `phone`, at most 10 characters), `notes` is longer than 1000 characters, or only one of the two emergency contact fields is given.
- Only hikers register through this API, so for staff accounts these fields are always `null`.
- Staff can read all these hiker fields; `password_hash` and `salt` are never returned by any API.

Adding optional fields is a backward-compatible change, so it stays in `/api/v1`.

Password rule (registration, temporary password and password change): at least 8 characters.

Password change and temporary passwords:

- Login and `GET /auth/me` both return `mustChangePassword`. `PasswordChangeGate` uses it to redirect the signed-in user to `/change-password`.
- While `mustChangePassword` is `true`, every API that requires login answers `403 PASSWORD_CHANGE_REQUIRED`, except `GET /auth/me`, `POST /auth/logout` and `PUT /auth/password`.
- `PUT /auth/password` checks `currentPassword` against the stored hash (`401 INVALID_CREDENTIALS` if wrong). `newPassword` must follow the password rule and differ from `currentPassword` (`400 INVALID_INPUT` otherwise). A new salt is generated with the new hash. Any authenticated role can use it.
- Temporary passwords are set by the warden for employees and by staff for full hiker accounts created in MH-07 (random password).
- Temporary hikers (MH-07) have no email and no password, so they can never log in: `POST /auth/login` cannot match them.

Password recovery via email (MH-07), for every user with an email (hikers, employees, wardens):

- `POST /auth/password-reset/request` returns the same `202` response for valid email input whether or not an account exists, assuming token persistence succeeds. If the account exists, the backend generates 32 random bytes encoded as 64 hexadecimal characters, stores only the SHA-256 hash in `password_reset_token` (valid 24 hours), and attempts to email `<CLIENT_URL>/reset-password?token=<token>`. `CLIENT_URL` provides the frontend base URL. Invalid email input returns 400; unexpected database failures return 500.
- `POST /auth/password-reset/confirm` checks the token: unknown, expired or already used → `400 INVALID_RESET_TOKEN`. `newPassword` must follow the password rule (`400 INVALID_INPUT`). On success it saves the new hash and salt, sets `must_change_password` to `false` and marks all the valid tokens of the user as used. The user then logs in normally.
- The reset email is sent with the same `EmailSender` as the confirmation email, with its own template and the subject `Reset your password`. A failed email is logged and the answer is still `202`.
- Token creation and confirmation lock the user's row. Confirmation rechecks token validity under the lock using the database clock, replaces the password hash/salt, and consumes the valid tokens in one transaction. Concurrent confirmation cannot reuse the same token. Creating a new token does not itself invalidate previous tokens.

### Staff management API (warden only)

Employees cannot register through `POST /auth/register`. Only the warden creates them, from the warden page.

| API                                | Access | Parameters                                                       | Returns                                                                                                   | Errors                                                                                    |
| ---------------------------------- | ------ | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `POST /api/v1/staff/employees`     | warden | body: `email`, `firstName`, `lastName`, `phone`?, `password`     | `201` `{ id, email, firstName, lastName, phone, role: "employee", mustChangePassword: true }`             | `400 INVALID_INPUT`, `401 NOT_AUTHENTICATED`, `403 FORBIDDEN_ROLE`, `409 EMAIL_ALREADY_USED` |
| `GET /api/v1/staff/employees`      | warden | none                                                             | `200` `[ { id, email, firstName, lastName, phone, mustChangePassword, createdAt } ]`, ordered by last name, first name, id | `401 NOT_AUTHENTICATED`, `403 FORBIDDEN_ROLE`                                             |

- Access is `warden` only: an `employee` gets `403 FORBIDDEN_ROLE`, even though both are "staff".
- `POST`: `password` is the temporary password. It follows the same password rule as registration, and the other fields use the same validation as `POST /auth/register`. Missing, empty (`{}`), or non-object request bodies return `400 INVALID_INPUT` (`"Request body is missing or empty."`).
- The backend creates the `app_user` row with `role = 'employee'` and `must_change_password = true`, and stores only `password_hash` and `salt`, never the password itself.
- `emergencyContactName`, `emergencyContactPhone` and `notes` must be omitted from the request body: sending any of these keys, even with `null` or an empty string (`""`), returns `400 INVALID_INPUT` (`"<field> is only available for hikers."`). These fields stay NULL for employee accounts; any other unknown keys are ignored.
- The warden gives the temporary password to the employee in person. The employee logs in with `POST /auth/login` and must then change it with `PUT /auth/password`.
- `GET`: lists only users with role `employee`. `mustChangePassword` tells the warden which employees have not logged in and changed their password yet.
- Employees cannot be deactivated or deleted.

## 2. API by story

### MH-01 — Book a table

#### `GET /api/v1/slots`

- **Type:** GET, public.
- **Parameters (query):** `date` required, format `YYYY-MM-DD`, a day in hut local time (Europe/Rome).
- **Returns:** `200` with the slots of that day, ordered by time. Empty list if there are none.

```json
[
  {
    "id": 7,
    "startAt": "2026-11-01T11:00:00.000Z",
    "endAt": "2026-11-01T12:00:00.000Z",
    "totalSeats": 40,
    "freeSeats": 12,
    "bookable": true,
    "menu": "**Lunch**\n- Barley soup"
  }
]
```

`bookable` is `false` when less than 2 hours are left before the start, or the slot is in the past. It only looks at the time: a full slot can still be `bookable`, so check `freeSeats` too. `menu` is the menu staff wrote for the slot in MH-10, `null` if not defined yet; it is shown to everyone by [MH-11](#mh-11--view-meal-details).

- **Errors:** `400 INVALID_DATE` if `date` is missing or invalid.

#### `POST /api/v1/reservations`

- **Type:** POST, logged-in `hiker` only.
- **Parameters (body):** `slotId`, `partySize`, and `requirements`? (party requirements, MH-05).

```json
{
  "slotId": 7,
  "partySize": 6,
  "requirements": [
    { "peopleCount": 1, "hasAllergies": true, "description": "Vegan, peanut allergy" },
    { "peopleCount": 1, "hasAllergies": true, "description": "Shellfish allergy" },
    { "peopleCount": 2, "hasAllergies": false, "description": "Vegetarian" }
  ]
}
```

- **Returns:** `201` with the booking, the assigned tables and the saved requirements (with their `id`, in the order they were sent). `createdAt` is the booking time; `updatedAt` is `null` until the booking is changed (MH-06).

```json
{
  "id": 31,
  "slotId": 7,
  "startAt": "2026-11-01T11:00:00.000Z",
  "partySize": 6,
  "status": "confirmed",
  "tables": [
    { "tableNumber": 3, "seats": 4 },
    { "tableNumber": 5, "seats": 2 }
  ],
  "requirements": [
    { "id": 12, "peopleCount": 1, "hasAllergies": true, "description": "Vegan, peanut allergy" },
    { "id": 13, "peopleCount": 1, "hasAllergies": true, "description": "Shellfish allergy" },
    { "id": 14, "peopleCount": 2, "hasAllergies": false, "description": "Vegetarian" }
  ],
  "createdAt": "2026-10-20T08:15:00.000Z",
  "updatedAt": null,
  "confirmationSent": true
}
```

Tables are shared with other parties. The whole party goes to the smallest table with enough free seats. If no table is big enough, the party is split: the tables with the most free seats are filled first, and the rest goes to the smallest table that fits them (`tableAssignment.service.js`).

- **Errors:**
  - `400 INVALID_INPUT`: `slotId` or `partySize` missing, not an integer, or less than 1, `requirements` not valid (see MH-05), or the body is not valid JSON.
  - `401 NOT_AUTHENTICATED`: user not logged in, or the cookie is invalid or expired.
  - `403 FORBIDDEN_ROLE`: user is not a `hiker`.
  - `404 SLOT_NOT_FOUND`: the slot does not exist.
  - `409 ALREADY_BOOKED`: the hiker already has a confirmed booking for this slot. Only one booking per slot is allowed; to add people the hiker changes the booking (MH-06).
  - `409 NOT_ENOUGH_SEATS`: the free seats of the slot, over all its tables, are not enough for the party.
  - `422 BOOKING_CLOSED`: less than 2 hours left, or the slot is in the past.

The checks and the inserts into `reservation`, `reservation_seat` and `reservation_requirement` go in the same transaction, with `SELECT … FOR UPDATE` on the `slot` row, so two concurrent bookings for the same slot run one after the other and cannot take the same seats.

### MH-02 — Define slot capacity

#### `POST /api/v1/slots`

- **Type:** POST, staff only.
- **Parameters (body):** `startAt` and `endAt` with an offset (e.g. `+01:00` or `Z`), and _exactly one_ of `tables` and `copyTablesFromSlotId`. `copyTablesFromSlotId` copies the table numbers and seats of another slot, not its bookings.

```json
{
  "startAt": "2026-11-01T12:00:00+01:00",
  "endAt": "2026-11-01T13:00:00+01:00",
  "tables": [
    { "tableNumber": 1, "seats": 4 },
    { "tableNumber": 2, "seats": 6 }
  ]
}
```

```json
{
  "startAt": "2026-11-01T13:00:00+01:00",
  "endAt": "2026-11-01T14:00:00+01:00",
  "copyTablesFromSlotId": 7
}
```

- **Returns:** `201` with `{ id, startAt, endAt, totalSeats, tables: [ { id, tableNumber, seats } ] }`, tables ordered by number.
- **Errors:**
  - `400 INVALID_INPUT`: missing dates or dates without an offset, `endAt` not after `startAt`, `tableNumber` or `seats` not a positive integer, repeated `tableNumber`, empty list, both (or neither) of `tables` and `copyTablesFromSlotId`, or the body is not valid JSON.
  - `401 NOT_AUTHENTICATED`: user not logged in, or the cookie is invalid or expired.
  - `403 FORBIDDEN_ROLE`: user is not staff.
  - `404 SLOT_NOT_FOUND`: the slot to copy from does not exist.
  - `409 SLOT_OVERLAP`: the slot overlaps with an existing one. Back-to-back slots (one ends when the next starts) do not overlap.

#### `GET /api/v1/slots/:id`

- **Type:** GET, staff only.
- **Parameters (path):** slot `id`.
- **Returns:** `200` with `{ id, startAt, endAt, totalSeats, menu, tables: [ { id, tableNumber, seats, freeSeats } ] }`, tables ordered by number. `menu` is `null` if not defined yet (MH-10).
- **Errors:** `400 INVALID_INPUT` (`id` not a positive integer), `401 NOT_AUTHENTICATED`, `403 FORBIDDEN_ROLE`, `404 SLOT_NOT_FOUND`.

### MH-03 — Receive confirmation

No API of its own. After a successful booking, `POST /api/v1/reservations` (MH-01) or `POST /api/v1/staff/reservations` (MH-07) attempts a confirmation email to the booked hiker's address, after the commit. Temporary hikers have no email and receive `confirmationSent: false` without a send attempt. The email contains the booking reference, slot date and time, party size, party requirements (MH-05) and the hiker's name. It does not contain table numbers: they are not shown to the hiker (issue 24), they only appear in the booking response.

- If sending succeeds, the response returns `confirmationSent: true` and `confirmation_sent_at` is saved. If only saving `confirmation_sent_at` fails, the response still returns `true`, because the hiker did receive the email; the error is logged on the server.
- If sending fails, the booking stays valid and the response returns `confirmationSent: false`, so the frontend can tell the hiker the booking succeeded even though the email was not sent.

The email is sent through an internal `EmailSender` interface, so the external email provider can be chosen later without changing the API.

Implementation:

- `EmailSender` (`App/backend/src/emails/emailSender.js`) sends over SMTP with Nodemailer, configured by the `SMTP_*` and `MAIL_FROM` variables in `App/docker/.env`. In development the SMTP server is Mailpit (see the README). Changing provider only means changing these variables.
- The body is the React Email template `BookingConfirmationEmail` (`App/backend/src/emails/confirmationEmails.jsx`), rendered both as HTML and as plain text.
- Subject: `Booking confirmed – MH-<reservation id>`. Recipient: the hiker's email in `app_user`. Dates and times are shown in the `Europe/Rome` time zone.
- The email is sent after the transaction has been committed and its database connection released. The response waits for it, with SMTP timeouts of 5 s for connection and greeting and 10 s for sending, so a slow server cannot hold the booking response for long.
- A failed email is logged on the server and never turns into an error response. Bookings with `confirmation_sent_at` NULL are the ones whose email was not sent (or, rarely, sent but not recorded: check the server log).
- After a change (MH-06), `PATCH /api/v1/reservations/:id` sends a "booking updated" email with the same template (heading "Your reservation has been updated") and the same rules, with the subject `Booking updated – MH-<reservation id>`. It is sent only when the booking really changed. `confirmation_sent_at` refers only to the first confirmation and is not changed.
- After a cancellation (MH-08), a "booking cancelled" email is sent in the same way, with the subject `Booking cancelled – MH-<reservation id>`. Only hikers who can log in cancel, so they always have an email.

### MH-04 — Check availability

Public, no login. The user gives date, time and party size; the system finds the slot that covers that time and answers based on the free seats and the table layout. No alternative slots are suggested: the user can just check a different date or time.

#### `GET /api/v1/availability`

- **Type:** GET, public.
- **Parameters (query):** all required.
  - `date`: format `YYYY-MM-DD` (e.g. `2026-11-01`).
  - `time`: format `HH:MM`, hut local time (e.g. `12:30`).
  - `partySize`: integer, at least 1 (e.g. `6`).

  Example: `GET /api/v1/availability?date=2026-11-01&time=12:30&partySize=6`

- **Returns:** `200` whether or not there is room: "full" is not an error. The matching slot is the one with `start_at <= date + time < end_at`.

```json
{
  "date": "2026-11-01",
  "time": "12:30",
  "partySize": 6,
  "available": true,
  "slot": {
    "id": 7,
    "startAt": "2026-11-01T11:00:00.000Z",
    "endAt": "2026-11-01T12:00:00.000Z"
  },
  "freeSeats": 6,
  "allocation": [
    { "tableNumber": 1, "seats": 2 },
    { "tableNumber": 4, "seats": 3 },
    { "tableNumber": 6, "seats": 1 }
  ]
}
```

```json
{
  "date": "2026-11-01",
  "time": "12:30",
  "partySize": 6,
  "available": false,
  "reason": "NOT_ENOUGH_SEATS",
  "slot": {
    "id": 7,
    "startAt": "2026-11-01T11:00:00.000Z",
    "endAt": "2026-11-01T12:00:00.000Z"
  },
  "freeSeats": 4,
  "allocation": null
}
```

`reason` is one of:

- `NO_SLOT`: no slot covers that date and time (`slot` and `freeSeats` are `null`).
- `NOT_ENOUGH_SEATS`: the free seats of the slot, split over its tables, are not enough for the party.
- `BOOKING_CLOSED`: less than 2 hours left before the slot start, or the slot is in the past.

`allocation` is the "2 + 3 + 1" detail required by the story: how the party would be seated over the tables with free seats. When `available` is `true`, the frontend can pass `slot.id` and `partySize` to `POST /api/v1/reservations` (MH-01).

- **Errors:** `400 INVALID_INPUT` (`date`, `time` or `partySize` missing or invalid, `partySize` not an integer or less than 1).

It reads free seats from the `slot_table_free` view. Availability and reservation use separate allocation functions: both prefer a single fitting table and then larger capacities, but may select different table numbers for the remaining seats. The check does not hold seats: if someone books them in the meantime, MH-01 recalculates capacity under a slot-row lock and can return `409`.

### MH-05 — Party requirements

The hiker gives dietary restrictions and allergies for subsets of the party when creating the booking (`POST /api/v1/reservations`, MH-01), and can change them later with `PATCH /api/v1/reservations/:id` (MH-06). Staff read them, together with all the bookings, through the API below.

**`requirements` rules** (in the body of `POST /api/v1/reservations`):

- Optional. Missing or an empty list means no requirements.
- Each item has `peopleCount` (integer, at least 1), `hasAllergies` (boolean) and `description` (non-empty string after trimming, at most 500 characters, saved trimmed).
- `hasAllergies: true` means special care is needed during preparation; the details go in `description`.
- The sum of `peopleCount` must not exceed `partySize`, so a booking has at most `partySize` requirements. A person without requirements is simply not counted.
- Any rule broken → `400 INVALID_INPUT`.
- The confirmation email (MH-03) lists the requirements, one per line, as `<peopleCount> × <description>`, with requirements with allergies listed first and marked `ALLERGY`, e.g. `1 × ALLERGY: Vegan, peanut allergy`, then `2 × Vegetarian`.

#### `GET /api/v1/reservations`

- **Type:** GET, staff only. The same path with `POST` is the hiker booking API (MH-01).
- **Parameters (query):** all optional, they can be combined. Without filters it returns all the bookings.
  - `date`: format `YYYY-MM-DD`, a day in hut local time (Europe/Rome); bookings whose slot starts on that day.
  - `slotId`: positive integer.
  - `status`: `confirmed` or `cancelled`.
- **Returns:** `200` with the list of bookings, ordered by slot start, then by booking date. Empty list if there are none.

```json
[
  {
    "id": 31,
    "slot": {
      "id": 7,
      "startAt": "2026-11-01T11:00:00.000Z",
      "endAt": "2026-11-01T12:00:00.000Z"
    },
    "partySize": 6,
    "status": "confirmed",
    "createdAt": "2026-10-20T08:15:00.000Z",
    "updatedAt": null,
    "cancelledAt": null,
    "cancelledBy": null,
    "confirmationSent": true,
    "hiker": {
      "id": 4,
      "email": "anna@example.com",
      "firstName": "Anna",
      "lastName": "Neri",
      "phone": "3331234567",
      "emergencyContactName": "Marco Neri",
      "emergencyContactPhone": "3337654321",
      "notes": null,
      "isTemporary": false
    },
    "createdBy": null,
    "tables": [
      { "tableNumber": 3, "seats": 4 },
      { "tableNumber": 5, "seats": 2 }
    ],
    "hasAllergies": true,
    "requirements": [
      { "id": 12, "peopleCount": 1, "hasAllergies": true, "description": "Vegan, peanut allergy" },
      { "id": 13, "peopleCount": 1, "hasAllergies": true, "description": "Shellfish allergy" },
      { "id": 14, "peopleCount": 2, "hasAllergies": false, "description": "Vegetarian" }
    ]
  }
]
```

`updatedAt` is the time of the last change (MH-06), `null` if the booking was never changed. `createdBy` is the staff member who entered the booking (MH-07), as `{ id, firstName, lastName, role }`, or `null` if the hiker booked on the web. For a temporary hiker `hiker.isTemporary` is `true` and `email` is `null`. `cancelledAt` and `cancelledBy` (`{ id, firstName, lastName, role }`) are set only for cancelled bookings (MH-08). Staff cannot cancel bookings (MH-08), so this list has no `cancellable` flag. `hasAllergies` at booking level is `true` when at least one requirement has allergies, so the staff can spot these bookings at a glance. `requirements` lists the ones with allergies first. `hiker` never contains `password_hash` or `salt`.

- **Errors:**
  - `400 INVALID_INPUT`: `date`, `slotId` or `status` not valid.
  - `401 NOT_AUTHENTICATED`: user not logged in, or the cookie is invalid or expired.
  - `403 FORBIDDEN_ROLE`: user is not staff.

### MH-06 — Change a booking

The hiker can change the slot (date and time), the party size or the requirements of their own booking, up to 48 hours before the start of the booked slot. To pick the booking to change, the hiker sees their bookings with `GET /api/v1/me/reservations`.

#### `GET /api/v1/me/reservations`

- **Type:** GET, logged-in `hiker` only. Returns only the bookings of the logged-in hiker.
- **Parameters:** none.
- **Returns:** `200` with the hiker's current and upcoming bookings, confirmed and cancelled: only bookings whose slot has not ended yet, ordered by slot start. Past bookings are not returned, as no story needs them. Empty list if there are none.

```json
[
  {
    "id": 31,
    "slot": {
      "id": 7,
      "startAt": "2026-11-01T11:00:00.000Z",
      "endAt": "2026-11-01T12:00:00.000Z"
    },
    "partySize": 6,
    "status": "confirmed",
    "createdAt": "2026-10-20T08:15:00.000Z",
    "updatedAt": null,
    "cancelledAt": null,
    "changeable": true,
    "cancellable": true,
    "requirements": [
      { "id": 12, "peopleCount": 1, "hasAllergies": true, "description": "Vegan, peanut allergy" }
    ]
  }
]
```

`changeable` is `true` when the booking is `confirmed` and its slot starts in at least 48 hours, so the frontend can show or hide the "Change" button. `cancellable` is `true` when the booking is `confirmed` and its slot has not ended yet (MH-08), for the "Cancel" button; the list computes it with the database clock, while the cancel endpoint checks the slot end with the API server clock. Table numbers are not returned, as they are not shown to the hiker (issue 24).

- **Errors:** `401 NOT_AUTHENTICATED`, `403 FORBIDDEN_ROLE` (user is not a `hiker`).

#### `PATCH /api/v1/reservations/:id`

- **Type:** PATCH, logged-in `hiker` only, and only on their own booking.
- **Parameters (path):** booking `id`.
- **Parameters (body):** `slotId`?, `partySize`?, `requirements`?. At least one must be present; the missing ones stay as they are. Changing date and time means choosing another slot.

```json
{
  "slotId": 9,
  "partySize": 8,
  "requirements": [
    { "peopleCount": 1, "hasAllergies": true, "description": "Vegan, peanut allergy" },
    { "peopleCount": 3, "hasAllergies": false, "description": "Vegetarian" }
  ]
}
```

- **Returns:** `200` with the updated booking, in the same format as the `201` of `POST /api/v1/reservations`, with `updatedAt` set to the time of the change. `confirmationSent` tells whether the "booking updated" email was sent.

**Rules:**

- **48-hour limit:** the booking can be changed only if its current slot starts in at least 48 hours. The new slot only has to be bookable as in MH-01 (at least 2 hours before its start).
- **Requirements:** if `requirements` is present it replaces the whole list (an empty list removes them all); if it is missing they stay as they are. Same rules as MH-05, checked against the new party size: if the party size goes down and the current requirements count more people than the new party size, the hiker must send an updated `requirements` list.
- **Slot change:** the current seats are released and the tables of the new slot are assigned with the MH-01 rules. The hiker must not already have another confirmed booking in the new slot.
- **Party size up, same slot:** if the extra people fit in the free seats of the tables already assigned to the booking, the tables stay the same and the seats are added to them (starting from the table with the most free seats). Otherwise it is treated as a new booking: the current seats are released and the tables are assigned again with the MH-01 rules.
- **Party size down, same slot:** the tables stay the same and seats are removed, starting from the table where the booking has the fewest seats. A table whose seats are all removed is released (its `reservation_seat` row is deleted).
- **Only requirements changed:** seats and tables do not change.
- **Nothing changed:** if the values sent are the same as the current ones (same slot, same party size, same requirements, compared ignoring their order and surrounding spaces), nothing is written: `updated_at` keeps its value, no email is sent and the response has `confirmationSent: false`. The 48-hour limit and the other checks still apply.
- **All or nothing:** if there are not enough seats, or any rule is broken, the change is refused and the booking stays exactly as it was.
- On success `updated_at` is set to the current time and a "booking updated" email is sent after the commit (see MH-03).

- **Errors:**
  - `400 INVALID_INPUT`: `id` not a positive integer, no field in the body, `slotId` or `partySize` not valid, `requirements` not valid (see MH-05), or the body is not valid JSON.
  - `401 NOT_AUTHENTICATED`: user not logged in, or the cookie is invalid or expired.
  - `403 FORBIDDEN_ROLE`: user is not a `hiker`.
  - `404 RESERVATION_NOT_FOUND`: the booking does not exist or belongs to another hiker.
  - `404 SLOT_NOT_FOUND`: the new slot does not exist.
  - `409 RESERVATION_CANCELLED`: the booking is cancelled and cannot be changed.
  - `409 ALREADY_BOOKED`: the hiker already has a confirmed booking in the new slot.
  - `409 NOT_ENOUGH_SEATS`: not enough free seats for the new party size or in the new slot.
  - `422 CHANGE_CLOSED`: the current slot starts in less than 48 hours, or is in the past.
  - `422 BOOKING_CLOSED`: the new slot starts in less than 2 hours, or is in the past.

Everything happens in one transaction. The booking row is locked with `SELECT … FOR UPDATE`, then the slot rows involved (current and new) in ascending `id` order, so that concurrent changes and bookings cannot take the same seats and cannot deadlock. On a slot change the `reservation_seat` rows must be deleted before updating `reservation.slot_id`, because of the composite foreign key `(reservation_id, slot_id)`; then the new rows are inserted.

### MH-07 — Reserve for a hiker

Staff (`employee` and `warden`) enter reservations received by phone, message or in person. The hiker can be an existing one (registered or temporary), a new full account, or a new temporary hiker. Hiker and reservation are created in one call and one transaction, so a hiker is never created without a reservation.

#### `GET /api/v1/staff/hikers`

- **Type:** GET, staff only.
- **Parameters (query):** `q` required, at least 2 characters after trimming. Case-insensitive partial match on first name, last name, "first last", phone and email; SQL wildcard characters are escaped and treated literally.
- **Returns:** `200` with all the matching hikers (registered and temporary), ordered by last name, first name, so staff never miss an existing hiker and create a duplicate. Empty list if none matches.

```json
[
  { "id": 4, "firstName": "Anna", "lastName": "Neri", "email": "anna@example.com", "phone": "3331234567", "isTemporary": false },
  { "id": 57, "firstName": "Luca", "lastName": "Neri", "email": null, "phone": "3471112233", "isTemporary": true }
]
```

- **Errors:** `400 INVALID_INPUT` (`q` missing or shorter than 2 characters), `401 NOT_AUTHENTICATED`, `403 FORBIDDEN_ROLE`.

#### `POST /api/v1/staff/reservations`

- **Type:** POST, staff only.
- **Parameters (body):** `slotId`, `partySize`, `requirements`? (same rules as MH-05) and **exactly one** of:
  - `hikerId`: an existing hiker (registered or temporary);
  - `newHiker`: `{ email, firstName, lastName, phone?, emergencyContactName?, emergencyContactPhone?, notes? }`; creates a full hiker account. Email is at most 255 characters, names 1–100, phone fields at most 10 digits, emergency contact fields are paired, and notes are at most 1000 characters;
  - `temporaryHiker`: `{ firstName, lastName, phone? }`; creates a temporary hiker who cannot log in.

`slotId`, `partySize`, and `hikerId` must be positive 32-bit integers. New-hiker objects reject unsupported keys, including caller-provided role/password fields. Full and temporary hikers require first and last names. `requirements` uses the shared validation in `reservationValidation.js`.

```json
{
  "slotId": 7,
  "partySize": 4,
  "temporaryHiker": { "firstName": "Luca", "lastName": "Neri", "phone": "3471112233" },
  "requirements": [
    { "peopleCount": 1, "hasAllergies": true, "description": "Gluten allergy" }
  ]
}
```

- **Returns:** `201` with the booking in the same format as `POST /api/v1/reservations`, plus `hiker` (`{ id, firstName, lastName, email, phone, isTemporary }`) and `createdBy`. Only when `newHiker` is used, the response also contains `temporaryPassword`: it is shown once to the staff member, who gives it to the hiker in person or by phone; it is never stored or sent by email.

```json
{
  "id": 32,
  "slotId": 7,
  "startAt": "2026-11-01T11:00:00.000Z",
  "partySize": 4,
  "status": "confirmed",
  "createdAt": "2026-10-20T08:15:00.000Z",
  "updatedAt": null,
  "tables": [ { "tableNumber": 2, "seats": 4 } ],
  "requirements": [
    { "id": 15, "peopleCount": 1, "hasAllergies": true, "description": "Gluten allergy" }
  ],
  "hiker": { "id": 57, "firstName": "Luca", "lastName": "Neri", "email": null, "phone": "3471112233", "isTemporary": true },
  "createdBy": { "id": 2, "firstName": "Marta", "lastName": "Ricci", "role": "employee" },
  "confirmationSent": false
}
```

**Rules:**

- **Time:** the only time constraint is that the slot has not started yet (no 2-hour limit, unlike MH-01).
- **Seats and tables:** same rules as MH-01. One confirmed booking per hiker per slot.
- **New full account:** role `hiker`, random password of 12 characters generated by the backend (only hash and salt stored), `must_change_password = true`. The hiker must change the temporary password at first login.
- **Temporary hiker:** `is_temporary = true`, no email and no password. Cannot log in and cannot become a full account later.
- **Confirmation email (MH-03):** sent if the hiker has an email; for a temporary hiker `confirmationSent` is `false`. No email with the password is ever sent.
- `reservation.created_by` is set to the logged-in staff member.
- **All or nothing:** if the booking fails (e.g. not enough seats), the new hiker is not created either.

- **Errors:**
  - `400 INVALID_INPUT`: `slotId` or `partySize` not valid, none or more than one of `hikerId`, `newHiker`, `temporaryHiker`, hiker fields not valid, `requirements` not valid, or the body is not valid JSON.
  - `401 NOT_AUTHENTICATED`, `403 FORBIDDEN_ROLE` (user is not staff).
  - `404 HIKER_NOT_FOUND`: `hikerId` does not exist or is not a hiker.
  - `404 SLOT_NOT_FOUND`: the slot does not exist.
  - `409 EMAIL_ALREADY_USED`: the email of `newHiker` already belongs to an account (search the hiker and use `hikerId`).
  - `409 ALREADY_BOOKED`: the hiker already has a confirmed booking for this slot.
  - `409 NOT_ENOUGH_SEATS`: not enough free seats in the slot.
  - `422 SLOT_STARTED`: the slot has already started.

### MH-08 — Cancel a booking

The hiker can cancel their own booking at any time until the slot ends, also while the slot is in progress, so the freed seats can go to other guests. Only the hiker can cancel: staff (`employee` and `warden`) cannot, and there is no staff cancel endpoint. For now a booking of a temporary hiker (MH-07), who cannot log in, cannot be cancelled. The course clarification says there are no time constraints; bookings whose slot has already ended are the only exception, so the history of past meals stays as it was.

A cancellation does not delete anything: the booking gets `status = 'cancelled'`, `cancelled_at` and `cancelled_by`. Its seats become free at once, because `slot_table_free` counts only confirmed bookings; the seat and requirement rows are kept as history. After a cancellation the hiker can book the same slot again.

#### `POST /api/v1/reservations/:id/cancel`

- **Type:** POST, logged-in `hiker` only, and only on their own booking.
- **Parameters (path):** booking `id`. No body.
- **Returns:** `200` with the cancelled booking.

```json
{
  "id": 31,
  "slotId": 7,
  "startAt": "2026-11-01T11:00:00.000Z",
  "partySize": 6,
  "status": "cancelled",
  "cancelledAt": "2026-10-28T09:30:00.000Z",
  "cancelledBy": { "id": 4, "firstName": "Anna", "lastName": "Neri", "role": "hiker" },
  "confirmationSent": true
}
```

`confirmationSent` is `true` if the "booking cancelled" email was sent. It is `false` if sending failed; the failure is logged and does not undo the cancellation.

- **Errors:**
  - `400 INVALID_INPUT`: `id` not a positive integer.
  - `401 NOT_AUTHENTICATED`: user not logged in, or the cookie is invalid or expired.
  - `403 FORBIDDEN_ROLE`: user is not a `hiker` (e.g. staff).
  - `404 RESERVATION_NOT_FOUND`: the booking does not exist or belongs to another hiker.
  - `409 RESERVATION_CANCELLED`: the booking is already cancelled.
  - `422 SLOT_ENDED`: the slot has already ended.

**Rules:**
- The booking row is locked with `SELECT … FOR UPDATE`, so a cancellation and a change (MH-06) of the same booking run one after the other.
- `status`, `cancelled_at` and `cancelled_by` (the hiker) are updated in one transaction; `reservation_seat` and `reservation_requirement` rows are not touched.
- After the commit a "booking cancelled" email is sent if the hiker has an email. `confirmationSent` is `false` when there is no email address or sending fails; a sending failure is logged and never undoes the cancellation (MH-03).

### MH-09 — Repeat a weekly schedule

Staff (`employee` and `warden`) copy all the slots of one week, with their tables, into one or more following weeks, so recurring slots do not have to be created one by one. A week goes from Monday to Sunday in hut local time (Europe/Rome). The copied slots are normal slots: they can be adjusted later one by one.

#### `POST /api/v1/slots/copy-week`

- **Type:** POST, staff only.
- **Parameters (body):**
  - `sourceWeekStart`: format `YYYY-MM-DD`, the Monday of the week to copy.
  - `targetWeekStart`: format `YYYY-MM-DD`, the Monday of the first week to fill.
  - `weeks`?: integer from 1 to 12, default 1. Number of consecutive weeks to fill, starting from `targetWeekStart`.
  - `copyMenus`?: boolean, default `false`. When `true`, each new slot also gets a copy of the menu (MH-10) of its source slot.

```json
{
  "sourceWeekStart": "2026-11-02",
  "targetWeekStart": "2026-11-09",
  "weeks": 3,
  "copyMenus": true
}
```

- **Returns:** `201` with the created slots, ordered by start, and the number of slots replaced.

```json
{
  "createdSlots": [
    { "id": 41, "startAt": "2026-11-09T11:00:00.000Z", "endAt": "2026-11-09T12:00:00.000Z", "totalSeats": 40 },
    { "id": 42, "startAt": "2026-11-09T17:30:00.000Z", "endAt": "2026-11-09T19:00:00.000Z", "totalSeats": 36 }
  ],
  "replacedSlots": 2
}
```

**Rules:**

- **What is copied:** for each slot of the source week, a new slot on the same weekday with the same local start and end time, and the same tables (`tableNumber`, `seats`). Times are kept in hut local time, so a 12:00 slot stays at 12:00 across a daylight saving change. Reservations are never copied.
- **Menus:** by default the menus (MH-10) are not copied, because they may vary from week to week: the new slots start without a menu, and staff set it for each slot, reusing previous menus if they want. With `copyMenus: true` each new slot gets its own copy of the menu of its source slot (or no menu, if the source slot has none); changing it later does not change the source slot. This follows the course clarification on MH-09.
- **Slots across two weeks:** a slot belongs to the week in which it **starts**. The copy takes every slot that starts in the source week (from Monday 00:00 to the next Monday 00:00, hut local time), also when it ends in the following week (e.g. a slot from Sunday 23:00 to Monday 01:00). It is copied to the Sunday of the target week and still ends on the following Monday. In the same way, the existing schedule of a target week is made of the slots that start in that week; a slot that starts the Sunday before and ends on the Monday of a target week belongs to the previous week and is not replaced.
- **Existing schedule:** if a target week already has slots, they are completely replaced (deleted together with their tables) — but only if none of them has reservations. A reservation of any status blocks the copy: cancelled reservations are kept as history (MH-08).
- **Target weeks:** must start after today and must not include the source week.
- **At most 12 weeks per request:** `weeks` goes from 1 to 12, so one request can fill up to about three months, roughly a hut season. The limit is a team choice, not a requirement of the story. It exists because the whole copy runs in one transaction that locks the slots of every target week: an unlimited value could create thousands of slots and keep bookings waiting for a long time, and a typing mistake (e.g. `100` instead of `10`) could replace the schedule of months ahead. To fill more than 12 weeks, staff send another request starting from the first week not yet filled.
- **All or nothing:** if any target week cannot be filled, nothing is created or deleted.
- `slot.created_by` of the new slots is the logged-in staff member.

- **Errors:**
  - `400 INVALID_INPUT`: a date missing, invalid or not a Monday, `weeks` not an integer from 1 to 12, `copyMenus` not a boolean, or the body is not valid JSON.
  - `401 NOT_AUTHENTICATED`, `403 FORBIDDEN_ROLE` (user is not staff).
  - `404 NO_SLOTS_IN_SOURCE_WEEK`: the source week has no slots.
  - `409 TARGET_WEEK_HAS_RESERVATIONS`: a slot of a target week has reservations.
  - `409 SLOT_OVERLAP`: a copied slot overlaps with a slot that is not replaced, i.e. one that starts outside the target weeks (e.g. a copied Sunday 23:00–01:00 slot and an existing slot that starts at 00:30 on the Monday after the last target week).
  - `422 TARGET_WEEK_NOT_VALID`: a target week does not start after today or includes the source week.

Everything happens in one transaction, which takes two locks, in this order:

1. **The slot-creation lock of MH-02** (`pg_advisory_xact_lock(hashtext('slot-time-overlap'))`), the same transaction-scoped advisory lock that `POST /api/v1/slots` takes. A copy and a slot creation, or two copies, therefore run one after the other, so neither can create a slot that overlaps one the other is creating.
2. **The slot rows of the source week and of the target weeks**, in one `SELECT … ORDER BY id FOR UPDATE`. The target rows take the same lock MH-01 and MH-07 take, so a booking cannot be made on a slot while it is being replaced: once the copy is committed, that booking gets `404 SLOT_NOT_FOUND`. The source rows stay unchanged (tables and menu) while they are copied.

Both locks are released at commit or rollback. Deadlocks are avoided with two rules that every operation follows:

- **The advisory lock comes before any slot row lock.** `POST /api/v1/slots` takes only the advisory lock; when it copies the tables of another slot (`copyTablesFromSlotId`), it takes the advisory lock first and then `FOR SHARE` on the source slot.
- **Several slot rows are locked in ascending `id` order.** MH-01 and MH-07 lock a single slot; MH-06 locks the current and the new slot of a booking in ascending `id` order, and MH-09 locks source and target slots in the same order. Without this rule, a booking moved from a source slot to a target slot with a lower `id` could wait for the copy while the copy waits for it.

### MH-10 — Define menus

Staff (`employee` and `warden`) write the menu of each slot, so hikers know what the hut serves and when. A menu is free text with basic formatting. To save time, staff can start from a menu used before and change it; the change only affects the slot being edited.

The menu supports bold (`**text**`), italic (`*text*`), and item lists with sub-items (`- item`, sub-items indented by two spaces). `\*` shows a literal asterisk. The backend trims the text before saving it and does not check the formatting. The frontend renders the supported formatting and shows anything else, raw HTML included, as plain text.

```markdown
**Dinner**
- Barley soup
- Venison stew
  - *with polenta*
- Blueberry tart
```

MH-10 covers the staff side: writing menus, reusing them, and reading them in `GET /api/v1/slots/:id` (MH-02). Showing menus to hikers and visitors is part of MH-11.

#### `PUT /api/v1/slots/:id/menu`

- **Type:** PUT, staff only.
- **Parameters (path):** slot `id`.
- **Parameters (body):** `menu` accepts a string or `null`. The backend trims leading and trailing whitespace, keeps indentation inside the menu, and saves the resulting text. The limit is 5,000 Unicode code points after trimming. A `null` value or a string that is empty after trimming removes the menu.

```json
{
  "menu": "**Dinner**\n- Barley soup\n- Venison stew\n  - *with polenta*\n- Blueberry tart"
}
```

- **Returns:** `200` with `{ slotId, menu }`, where `menu` is the saved text after trimming, or `null` when the menu was removed. Removing the menu of a slot that has none also returns `200`.
- **Rule:** the menu can be set, changed or removed only until the slot starts, checked against the database clock. Once the meal has started, the menu stays as hikers saw it when they chose the slot, and the menu of a past meal stays as it was served.
- **Errors:**
  - `400 INVALID_INPUT` applies if `id` is not a whole number made only of digits from 1 to 2147483647, if `menu` is missing or has a value other than a string or `null`, or if the trimmed menu exceeds 5,000 Unicode code points or contains a NUL (`\u0000`) or invalid Unicode such as an unpaired surrogate. It also applies if the body cannot be decompressed or parsed as JSON. An invalid `id` is reported before an invalid `menu`.
  - `401 NOT_AUTHENTICATED`, `403 FORBIDDEN_ROLE` (user is not staff), `403 PASSWORD_CHANGE_REQUIRED` (the temporary password must be changed first).
  - `404 SLOT_NOT_FOUND`: the slot does not exist.
  - `413 PAYLOAD_TOO_LARGE` and `415 UNSUPPORTED_MEDIA_TYPE`: see [API conventions](#1-api-conventions).
  - `422 SLOT_STARTED`: the slot has already started (same code as MH-07). This applies to removals too.

#### `GET /api/v1/staff/menus`

- **Type:** GET, staff only. Lists previous menus to reuse.
- **Parameters:** none.
- **Returns:** `200` with all the different menus defined so far, past and future slots included, ordered by the start of the last slot that uses them, newest first. `lastSlot` is the slot with the latest start among those with that menu; when two of them start at the same time, it is the one with the higher `id`. A menu that no slot uses anymore is no longer listed. Empty list if no menu has been defined yet. The list is not paginated.

```json
[
  {
    "menu": "**Dinner**\n- Barley soup\n- Venison stew\n  - *with polenta*\n- Blueberry tart",
    "lastSlot": { "id": 9, "startAt": "2026-11-01T17:30:00.000Z" }
  }
]
```

To reuse a menu, the frontend copies its text into the editor of the new slot; staff can change it and save it with `PUT /api/v1/slots/:id/menu`. Two menus are the same only if their text is exactly the same: menus that differ only by case, spaces or accents are listed separately.

- **Errors:** `401 NOT_AUTHENTICATED`, `403 FORBIDDEN_ROLE` (user is not staff), `403 PASSWORD_CHANGE_REQUIRED` (the temporary password must be changed first).

### MH-11 — View meal details

No new endpoint. MH-11 adds the `menu` field to the public `GET /api/v1/slots?date=` (MH-01), so any user, logged in or not, sees the meal times and the menus of a day: for each slot it returns `startAt`, `endAt`, `menu` (written by staff in MH-10, `null` if not defined yet), `freeSeats` and `bookable`. So the user can choose a slot that suits the party, check it with `GET /api/v1/availability` (MH-04) and book it with `POST /api/v1/reservations` (MH-01). Adding this field is a backward-compatible change, so it stays in `/api/v1`.

MH-11 reads the `slot.menu` column that staff update through MH-10.

The frontend shows the menu with the same formatting rules as MH-10 (bold, italic, lists and sub-items, no raw HTML), and a "Menu not available yet" message when `menu` is `null`.

### MH-12 — Monitor occupancy

Staff (`employee` and `warden`) see, for every slot of a period, how many seats are booked and how many are still free, so they can monitor demand and prepare the meals accordingly. The data is read-only: it does not change slots or bookings.

#### `GET /api/v1/staff/occupancy`

- **Type:** GET, staff only.
- **Parameters (query):** both required.
  - `from`: format `YYYY-MM-DD`, first day of the period, in hut local time (Europe/Rome).
  - `to`: format `YYYY-MM-DD`, last day of the period, included. Must not be before `from`.

  Example: `GET /api/v1/staff/occupancy?from=2026-11-02&to=2026-11-08`

- **Returns:** `200` with the slots that start in the period, past slots included, ordered by start and then by `id`, because MH-02 allows several slots that start at the same time. Empty list if there are none.

```json
[
  {
    "id": 7,
    "startAt": "2026-11-02T11:00:00.000Z",
    "endAt": "2026-11-02T12:00:00.000Z",
    "totalSeats": 40,
    "bookedSeats": 28,
    "freeSeats": 12,
    "reservationCount": 6,
    "tables": [
      { "tableNumber": 1, "seats": 4, "bookedSeats": 4, "freeSeats": 0 },
      { "tableNumber": 2, "seats": 6, "bookedSeats": 3, "freeSeats": 3 }
    ]
  }
]
```

**Rules:**

- **What counts as booked:** only `confirmed` bookings. The seats of a cancelled booking (MH-08) are free again, as in MH-04. Bookings entered by staff (MH-07) count like web bookings.
- **Fields:** `bookedSeats` is the sum of the seats taken by confirmed bookings, `freeSeats = totalSeats - bookedSeats`, and `reservationCount` is the number of confirmed bookings (parties) of the slot; it is a number, while `reservations` in the other APIs is a list of bookings. `tables` gives the same numbers for each table, ordered by table number.
- **Period:** a slot belongs to the day on which it **starts**, in hut local time, as in MH-09. The day of a slot is computed in `Europe/Rome`, like the other day filters (`GET /api/v1/slots?date=`, `GET /api/v1/reservations?date=`), not by adding 24 hours per day in UTC: the days when daylight saving time starts or ends last 23 or 25 hours, and a slot near midnight would end up in the wrong day. The period is at most 31 days (`to - from <= 30`), so one request covers a month. The limit is a team choice, not a requirement of the story; for a longer period the frontend sends more requests. The frontend decides which period to offer: a single day (`from` equal to `to`) or a whole week.
- **Past slots:** they are included, so staff can compare demand with previous meals. The numbers are not frozen: they are computed from the bookings as they are now.
- The response does not contain the hikers or the requirements; the details of each booking are in `GET /api/v1/reservations` (MH-05).

- **Errors:**
  - `400 INVALID_INPUT`: `from` or `to` missing or not a valid date, `to` before `from`, or a period longer than 31 days.
  - `401 NOT_AUTHENTICATED`: user not logged in, or the cookie is invalid or expired.
  - `403 FORBIDDEN_ROLE`: user is not staff. `403 PASSWORD_CHANGE_REQUIRED`: the temporary password must be changed first.

The numbers are read from the `slot_table_free` view in a single query, so the totals of a slot and of its tables come from the same snapshot. The query takes no locks: a booking made right after the read is shown at the next refresh.

### MH-20 — Register a hike

Before leaving, the hiker registers the planned hike, so the hut knows where to look if the hiker does not return as expected. A hike has a destination, a route, the planned departure date and time, the expected return date and time and, optionally, intermediate passage points. The two times follow the course clarification on MH-20: the expected return time is what lets the hut tell that a hiker has not returned as expected. To save time, the hiker can start from one of a few predefined hikes and change it; the saved hike is a copy, so changing it does not change the predefined one.

#### `GET /api/v1/predefined-hikes`

- **Type:** GET, logged-in `hiker` only.
- **Parameters:** none.
- **Returns:** `200` with the predefined hikes, ordered by destination. The list is fixed (issue 57): it is inserted by `seed.sql`, which the release image loads, and there is no API to change it. Empty list if the database has no predefined hikes.

```json
[
  {
    "id": 1,
    "destination": "Monviso summit",
    "route": "Via the Chiaretto lake and the Quintino Sella hut",
    "passagePoints": ["Chiaretto lake", "Viso Mozzo"]
  }
]
```

- **Errors:** `401 NOT_AUTHENTICATED`, `403 FORBIDDEN_ROLE` (user is not a `hiker`).

#### `POST /api/v1/hikes`

The whole endpoint is described here. MH-22 and MH-23 extend it: each point added by one of them is marked with the story.

- **Type:** POST, logged-in `hiker` only. The hike is registered for the logged-in hiker.
- **Parameters (body):**
  - `destination`: string, 1–200 characters after trimming.
  - `route`: string, 1–1000 characters after trimming, a text description (e.g. "via the Chiaretto lake").
  - `passagePoints`?: list of strings, at most 20, each 1–100 characters after trimming, in the order they are passed. Missing, `null`, or an empty list means no passage points.
  - `departureAt`: planned departure date and time, ISO 8601 with seconds and an offset (e.g. `2026-11-01T07:00:00+01:00` or `2026-11-01T06:00:00Z`).
  - `expectedReturnAt`: expected return date and time, in the same format.
  - `partySize`? **(MH-23)**: positive integer (at most 2147483647, like the other integers of the API), the number of people on the hike, **the registering hiker included** (`1` means the hiker goes alone). Missing or `null` means the hiker did not say. There is no other upper limit, because neither the story nor its clarifications give one.
  - `partyMembers`? **(MH-23)**: list of the other members whose details are known, the registering hiker excluded. Missing, `null` or an empty list means no details. Each member is an object with only these keys:
    - `firstName`: string, 1–100 characters after trimming, without NUL characters;
    - `lastName`: string, 1–100 characters after trimming, without NUL characters;
    - `phone`?: phone number, same rule as the registration phone (at most 10 characters); missing, `null` or an empty string means no phone.

```json
{
  "destination": "Monviso summit",
  "route": "Via the Chiaretto lake",
  "passagePoints": ["Chiaretto lake", "Viso Mozzo"],
  "departureAt": "2026-11-01T07:00:00+01:00",
  "expectedReturnAt": "2026-11-01T17:00:00+01:00",
  "partySize": 3,
  "partyMembers": [
    { "firstName": "Marco", "lastName": "Neri", "phone": "3337654321" }
  ]
}
```

In this example the party has 3 people: the hiker, Marco Neri, and one person whose details are not known.

- **Rules:**
  - `departureAt` and `expectedReturnAt` are both required.
  - `expectedReturnAt` must be after `departureAt`.
  - `departureAt` must be in the future: a hike must be registered before its planned start time, with no advance deadline or cutoff (registering even one minute before departure is allowed).
  - Overlapping hikes are not allowed for the same hiker (issue 62): if the hiker already has a registered hike whose time window `[departureAt, expectedReturnAt)` overlaps with the new one, the latest registration is rejected. Every saved hike counts, also one in progress. **(MH-22)** A hike marked as completed counts only until it was completed, so a cancelled hike does not count at all. Adjacent hikes that touch at an endpoint (e.g. `08:00–12:00` and `12:00–16:00`) do not overlap and are allowed.
  - The departure is compared with the database clock. When the departure is in the past and the hike also overlaps, the answer is `422 DEPARTURE_IN_PAST`.
  - The predefined hikes (see above) have no times and no party: the hiker always enters them.
  - **(MH-23) Partial party details:** the members listed can be fewer than the party, but not more: the number of `partyMembers` must be at most `partySize - 1`.
  - **(MH-23) Names need a number:** a non-empty `partyMembers` can be given only together with `partySize`, so staff always know how many people are out when they see some names. An empty list or `null` is accepted without `partySize`, so the frontend can always send the list.
  - **(MH-23) Member objects:** unknown keys in a member are refused with `400`, like the new-hiker objects of MH-07. Names are saved trimmed.
  - **(MH-23)** The party is saved together with the hike, in the same transaction, and can be updated before `departureAt` via `PUT /api/v1/hikes/:id/party`. Party members are not users: they have no account and do not log in.

- **Returns:** `201` with the registered hike.

```json
{
  "id": 18,
  "destination": "Monviso summit",
  "route": "Via the Chiaretto lake",
  "passagePoints": ["Chiaretto lake", "Viso Mozzo"],
  "departureAt": "2026-11-01T06:00:00.000Z",
  "expectedReturnAt": "2026-11-01T16:00:00.000Z",
  "createdAt": "2026-11-01T05:45:00.000Z",
  "partySize": 3,
  "partyMembers": [
    { "id": 5, "firstName": "Marco", "lastName": "Neri", "phone": "3337654321" }
  ],
  "completedAt": null,
  "status": "planned",
  "overdue": false
}
```

  - `createdAt`: the registration time.
  - `partySize` **(MH-23)**: `null` when not given.
  - `partyMembers` **(MH-23)**: the members with their `id`, in the order they were sent; an empty list when there are none.
  - `completedAt` **(MH-22)**: when the hike was marked as completed, `null` otherwise.
  - `status` **(MH-22)**, computed with the database clock:
    - `planned`: not completed and not started yet;
    - `in_progress`: not completed and already started, also when the expected return time has passed;
    - `completed`: completed at or after the departure;
    - `cancelled`: completed before the departure.
  - `overdue` **(MH-22)**: `true` when the hike is `in_progress` and `expectedReturnAt <= now`, with the database clock, the same rule as MH-21; `false` otherwise. So the hiker's page can remind the hiker to mark the hike as completed without comparing times with the browser clock.

  Adding fields is a backward-compatible change, so the endpoint stays in `/api/v1`.

- **Errors:**
  - `400 INVALID_INPUT`: `destination` or `route` missing, empty, too long, or containing NUL characters, `passagePoints` not a list of valid strings or longer than 20, `departureAt` or `expectedReturnAt` missing or not a valid date with seconds and an offset, `expectedReturnAt` not after `departureAt`, or the body is not valid JSON. **(MH-23)** Also: `partySize` not a positive integer, `partyMembers` not a list, a member that is not an object, has unknown keys, or has a missing, too long or NUL-containing name or an invalid phone, more members than `partySize - 1`, or a non-empty `partyMembers` without `partySize`.
  - `422 DEPARTURE_IN_PAST`: `departureAt` is not in the future (the hike has already started).
  - `409 OVERLAPPING_HIKE`: the hiker already has another hike whose `[departureAt, expectedReturnAt)` interval overlaps with the requested one.
  - `401 NOT_AUTHENTICATED`: user not logged in, or the cookie is invalid or expired.
  - `403 FORBIDDEN_ROLE`: user is not a `hiker`.

#### `GET /api/v1/me/hikes`

- **Type:** GET, logged-in `hiker` only. Returns only the hikes of the logged-in hiker; staff access to registered hikes is not part of MH-20.
- **Parameters:** none.
- **Returns:** `200` with the hiker's registered hikes, ordered by `departureAt`, latest first, in the same format as the `201` of `POST /api/v1/hikes`. Empty list if there are none.
- **Errors:** `401 NOT_AUTHENTICATED`, `403 FORBIDDEN_ROLE` (user is not a `hiker`).

Temporary hikers (MH-07) cannot log in, so they cannot register a hike.

### MH-21 — View active hikes

Staff (`employee` and `warden`) see all the hikers who are currently on a hike registered with MH-20, so they can monitor their expected return times and notice who has not come back.

#### `GET /api/v1/staff/hikes/active`

- **Type:** GET, staff only.
- **Parameters:** none.
- **Returns:** `200` with the active hikes, ordered by `expectedReturnAt`, the earliest first, so the hikes that should be back first, and the overdue ones, are at the top. Hikes with the same `expectedReturnAt` are ordered by `id`, so the order does not change from one refresh to the next. Empty list if no hiker is on a hike.

```json
[
  {
    "id": 18,
    "destination": "Monviso summit",
    "route": "Via the Chiaretto lake",
    "passagePoints": ["Chiaretto lake", "Viso Mozzo"],
    "departureAt": "2026-11-01T06:00:00.000Z",
    "expectedReturnAt": "2026-11-01T16:00:00.000Z",
    "overdue": false,
    "missing": false,
    "partySize": 3,
    "hiker": {
      "id": 4,
      "firstName": "Anna",
      "lastName": "Neri",
      "phone": "3331234567"
    }
  }
]
```

**Rules:**

- **Active hike:** a hike is active when `departureAt <= now` and it has not been marked as safely completed (MH-22). Hikes that have not started yet are not listed.
- **Overdue:** `overdue` is `true` when `expectedReturnAt <= now` and the hike is still active, so a hike is already overdue at the exact instant of its expected return time. An overdue hike stays in the list until it is marked as completed, because that is exactly the case staff must notice. `missing` is `true` when `expectedReturnAt + 2 hours <= now`: the hiker is then considered missing and staff are alerted ([MH-24](#mh-24--identify-overdue-hikers)).
- **Time:** the departure and the expected return are compared with the database clock. The frontend shows the times in hut local time (Europe/Rome).
- **Hiker:** only the hiker's name and `phone` (`null` if not given), which are enough to monitor the return times and call the hiker. `password_hash` and `salt` are never returned.
- **Party (MH-23):** `partySize` is the number of people on the hike (`null` if the hiker did not give it), so staff know how many people are out.
- **Not in this list (MH-25):** the hiker's email, emergency contact and notes, and the details of the party members, are not returned. Giving the warden the party, route and emergency information of an overdue hike, for the rescue services, is MH-25, which is not implemented.
- The list is read-only: staff cannot change or delete a hike from it.

- **Errors:**
  - `401 NOT_AUTHENTICATED`: user not logged in, or the cookie is invalid or expired.
  - `403 FORBIDDEN_ROLE`: user is not staff. `403 PASSWORD_CHANGE_REQUIRED`: the temporary password must be changed first.

The list is computed each time it is requested, so a hike appears when its departure time comes and becomes overdue when its expected return time passes, without any scheduled job.

**Refresh:** to monitor the expected return times, the active hikes page requests the list again **every minute**, like the MH-24 pop-ups, so `overdue` and `missing` change on the page without a manual reload. The page also shows when the list was last updated, and a **Refresh** button requests it at once. Each new request cancels the one still pending, so only the newest answer is used. See the [MH-21 guide](stories_detail/MH-21-view-active-hikes.md).

### MH-22 — Confirm safe arrival

The hiker marks their own hike as safely completed, so the hut knows no follow-up action is required: the hike leaves the list of active hikes (MH-21). Following the course clarification on MH-22, a hike can also be marked as completed before it starts: this means the hike has been cancelled.

#### `POST /api/v1/hikes/:id/complete`

- **Type:** POST, logged-in `hiker` only, and only on their own hike.
- **Parameters (path):** hike `id`. No body.
- **Returns:** `200` with the hike, in the same format as `GET /api/v1/me/hikes`.

```json
{
  "id": 18,
  "destination": "Monviso summit",
  "route": "Via the Chiaretto lake",
  "passagePoints": ["Chiaretto lake", "Viso Mozzo"],
  "departureAt": "2026-11-01T06:00:00.000Z",
  "expectedReturnAt": "2026-11-01T16:00:00.000Z",
  "createdAt": "2026-10-31T18:45:00.000Z",
  "partySize": 3,
  "partyMembers": [
    { "id": 5, "firstName": "Marco", "lastName": "Neri", "phone": "3337654321" }
  ],
  "completedAt": "2026-11-01T15:20:00.000Z",
  "status": "completed",
  "overdue": false
}
```

**Rules:**

- **Any time:** a hike can be completed before it starts, while it is in progress, or after its expected return time (an overdue hike, MH-21). There is no time limit.
- **Completed or cancelled:** `completedAt` is set to the current time of the database clock. If it is before `departureAt`, the hike was cancelled; otherwise it was completed after the hiker came back. Both are final: a completed hike cannot be reopened, changed or deleted.
- **Only once:** a hike that is already completed or cancelled is refused, so `completedAt` keeps the first time.
- **Only the hiker:** staff cannot complete a hike, following the story ("as a hiker"). An overdue hike stays in the staff list until the hiker marks it.
- **Effect on other stories:** the hike is no longer active for staff (MH-21). If the hiker was already considered missing, staff and wardens get a return alert ([MH-24](#mh-24--identify-overdue-hikers)). A completed hike counts for the overlap rule of MH-20 only until `completedAt`, so after a cancellation, or after an early return, the hiker can register another hike in the freed time.

**`completedAt`, `status` and `overdue` in the hike responses:** the hikes returned by `POST /api/v1/hikes` and `GET /api/v1/me/hikes` (MH-20) get three new fields, so the hiker sees the state of each hike, knows when they are late, and the frontend knows when to show the button to complete it. They are described with the response of [`POST /api/v1/hikes`](#post-apiv1hikes) (MH-20), each marked **(MH-22)**.

- **Errors:**
  - `400 INVALID_INPUT`: `id` not a positive integer.
  - `401 NOT_AUTHENTICATED`: user not logged in, or the cookie is invalid or expired.
  - `403 FORBIDDEN_ROLE`: user is not a `hiker` (e.g. staff).
  - `403 PASSWORD_CHANGE_REQUIRED`: the temporary password must be changed first (full hiker accounts created by staff in MH-07).
  - `404 HIKE_NOT_FOUND`: the hike does not exist or belongs to another hiker.
  - `409 HIKE_ALREADY_COMPLETED`: the hike is already completed or cancelled.

### MH-23 — Register party members

When registering a hike (MH-20), the hiker can give the number of people in the party and the details of the other members, so the hut knows who is taking part. Following the course clarifications on MH-23, both are optional: the hiker can give no information about the party, or give the number of people and the details of only some of them, because they may not know everyone. Additionally, until the hike's departure time (`departureAt`), the hiker can add or update the party size and party members of their registered hike.

MH-23 adds two optional fields, `partySize` and `partyMembers`, to the body of `POST /api/v1/hikes`, introduces [`PUT /api/v1/hikes/:id/party`](#put-apiv1hikesidparty) to update them before departure, and includes the same two fields on the hiker's own hikes in the responses of `POST /api/v1/hikes`, `GET /api/v1/me/hikes` (MH-20), `PUT /api/v1/hikes/:id/party` (MH-23), and `POST /api/v1/hikes/:id/complete` (MH-22). Staff see only `partySize` in the active hikes (MH-21) and in the alerts (MH-24); showing the party members to the warden is MH-25.

The fields, their rules and their errors are described in [`POST /api/v1/hikes`](#post-apiv1hikes) (MH-20) and [`PUT /api/v1/hikes/:id/party`](#put-apiv1hikesidparty) (MH-23). In short:

- `partySize` counts the registering hiker too; `partyMembers` lists only the other members whose details are known, at most `partySize - 1`.
- Both are optional: no information, or only some of the members, is accepted.
- Until `departureAt`, the hiker can update `partySize` and `partyMembers` through `PUT /api/v1/hikes/:id/party`.

#### `PUT /api/v1/hikes/:id/party`

- **Type:** PUT, logged-in `hiker` only, and only on their own hike.
- **Parameters (path):** hike `id` (positive integer, `1..2147483647`).
- **Parameters (body):** `partySize`? and `partyMembers`? (same types and rules as `POST /api/v1/hikes` above; unknown keys are rejected with `400 INVALID_INPUT`).

```json
{
  "partySize": 3,
  "partyMembers": [
    { "firstName": "Marco", "lastName": "Neri", "phone": "3337654321" },
    { "firstName": "Elena", "lastName": "Bianchi", "phone": null }
  ]
}
```

- **Returns:** `200` with the updated hike, in the same format as `GET /api/v1/me/hikes`, with `partyMembers` in the order they were sent. The members get new ids at each change.

```json
{
  "id": 18,
  "destination": "Monviso summit",
  "route": "Via the Chiaretto lake",
  "passagePoints": ["Chiaretto lake", "Viso Mozzo"],
  "departureAt": "2026-11-01T06:00:00.000Z",
  "expectedReturnAt": "2026-11-01T16:00:00.000Z",
  "createdAt": "2026-11-01T05:45:00.000Z",
  "partySize": 3,
  "partyMembers": [
    { "id": 7, "firstName": "Marco", "lastName": "Neri", "phone": "3337654321" },
    { "id": 8, "firstName": "Elena", "lastName": "Bianchi", "phone": null }
  ],
  "completedAt": null,
  "status": "planned",
  "overdue": false
}
```

**Rules:**

- **Before departure only:** the party can be updated at any time until `departureAt` (`departureAt > now` on the database clock), with no advance cutoff. Once the hike has started, or if it has been completed or cancelled (MH-22), updates are refused.
- **Full replacement:** the body is the whole party. `partySize` and `partyMembers` replace what is stored, in one transaction. A missing or `null` field is cleared, so always send both: to change only the size, send the current members too.
- **Same validation as `POST /api/v1/hikes`:** `partyMembers` can have at most `partySize - 1` items, a non-empty `partyMembers` requires `partySize`, names are trimmed (1–100 chars, no NUL), and `phone` accepts digits only (max 10 chars) or `null` / empty string.

- **Errors:**
  - `400 INVALID_INPUT`: `id` not a positive integer, malformed JSON body, unknown keys, invalid `partySize` or `partyMembers`, more members than `partySize - 1`, or non-empty `partyMembers` without `partySize`.
  - `401 NOT_AUTHENTICATED`: user not logged in, or the cookie is invalid or expired.
  - `403 FORBIDDEN_ROLE`: user is not a `hiker`.
  - `404 HIKE_NOT_FOUND`: the hike does not exist or belongs to another hiker.
  - `409 HIKE_ALREADY_COMPLETED`: the hike is already completed or cancelled.
  - `422 DEPARTURE_IN_PAST`: the hike has already started (`departureAt <= now`).

### MH-24 — Identify overdue hikers

Staff are alerted when a hiker has not marked the hike as completed (MH-22) by the expected return time, so they can assess the situation and start the safety procedure. Following the notes of the story:

- a hike that is not completed **2 hours** after its expected return time is considered **missing**, and an alert is sent;
- a new alert is sent **every following hour**, until **6 hours** after the expected return time. So a missing hike has at most 5 alerts: at 2, 3, 4, 5 and 6 hours late. After the sixth hour no more alerts are sent, but the hike stays missing until it is completed;
- each alert is a **pop-up** in the web app for staff and an **email to the wardens**.

Alerts stop as soon as the hiker completes the hike: a completed hike is never missing. A cancelled hike (MH-22) is never missing either.

**Return after an alert:** following the course clarification on MH-24, when a hiker who is already missing (at least one missing alert was created) completes the hike (MH-22), staff and wardens are told that the hiker is back, so they can stop any safety procedure they have started. This is a **return alert**: a pop-up for staff and an email to the wardens, the same recipients as the missing alerts. It is sent once per hike. A hike that is completed before it becomes missing, or cancelled, gets no return alert, because nobody was alerted about it.

#### Alert job

Nothing happens in the API when a hike becomes late, so the backend runs a job **every minute**, inside the API server process. A run starts only if no other run is in progress (see the [database reference](database.md)). Each run:

1. finds the hikes that are not completed and are at least 2 hours past `expectedReturnAt`, using the database clock;
2. for each of them computes the alert that is due, `hoursLate` = the whole hours passed since the expected return time, at most 6;
3. saves the alert in `hike_alert` only if that hike has no alert yet with that `hoursLate`; the unique constraint makes sure each alert is created once, also when the server restarts;
4. finds the hikes that have been completed and have at least one missing alert but no return alert yet, and saves a return alert for each of them (`kind: "returned"`), again at most once per hike;
5. after the commit, emails to every user with role `warden` the **latest missing alert of each hike that is still missing** and **every return alert**, when their email has not been sent yet, and records `email_sent_at`. This includes the alerts just created and the ones whose email failed in a previous run, so an email is retried every minute until it is sent. A missing alert is no longer sent once the hike is completed, and when a newer missing alert of the same hike exists, only the newer one is sent.

If the server was down or not reachable and several alerts of a hike are due at once, only the latest one is created and sent when it is available again, so wardens do not receive a burst of old alerts. This follows the course clarification on MH-24: in that case a single notification is enough. Alerts can arrive up to one minute late, because of the job interval.

**`hoursLate` 6 means "at least 6 hours":** `hoursLate` stops at 6, the last alert, but a hike can be much later than that (an old hike never completed, or after the server was down). So when `hoursLate` is 6, the email subject and the pop-up say "at least 6 h late", and the pop-up also shows the expected return time, from which the real delay can be read.

**Email:** sent with the same `EmailSender` as the booking emails (MH-03), with its own template and the subject `Missing hiker – <first name> <last name>, <hoursLate> h late` (`at least 6 h late` for the last alert). It contains the hiker's name and phone, the number of people in the party (MH-23), the destination, route and passage points, and the departure and expected return times in hut local time (Europe/Rome), with a link to the active hikes page (`<CLIENT_URL>/staff/hikes`, MH-21) when `CLIENT_URL` is set. The emergency contact, the notes and the party members are not included: giving them to the warden for the rescue services is MH-25, which is not implemented. A failed email is logged, `email_sent_at` stays NULL, and the next run tries again (step 5). The pop-up does not depend on the email.

**Return email:** same `EmailSender`, its own template, and the subject `Hiker returned – <first name> <last name>`. It says that the hiker has marked the hike as completed and no follow-up action is required, with the hiker's name, the hike (destination and route), the expected return time and the time the hike was completed, in hut local time. If no missing alert of that hike reached the wardens by email, it also says that earlier alerts may not have arrived by email and to check the app. Same retry rule as the missing alerts.

Return alerts can arrive up to one minute after the hiker completes the hike, because they are created by the job and not by `POST /api/v1/hikes/:id/complete`; this way the hiker's request does not wait for the email, and a failed email is retried like the others.

#### `GET /api/v1/staff/hike-alerts`

- **Type:** GET, staff only. Used by the frontend to show the pop-ups.
- **Parameters:** none.
- **Returns:** `200` with two kinds of alerts, told apart by `kind`:
  - `"missing"`: the latest missing alert of each hike that is still missing, ordered by `expectedReturnAt`, the earliest first, then by `id`. Missing alerts of hikes that have been completed in the meantime are not returned.
  - `"returned"`: the return alerts created in the last 24 hours, newest first, so a staff member who logs in some hours later still sees that the hiker is back. `hoursLate` is `null`, and `hike.completedAt` is the time the hike was completed.

  The missing alerts come first. Empty list if there are none.

```json
[
  {
    "id": 73,
    "kind": "missing",
    "hoursLate": 3,
    "createdAt": "2026-11-01T19:00:20.000Z",
    "hike": {
      "id": 18,
      "destination": "Monviso summit",
      "route": "Via the Chiaretto lake",
      "passagePoints": ["Chiaretto lake", "Viso Mozzo"],
      "departureAt": "2026-11-01T06:00:00.000Z",
      "expectedReturnAt": "2026-11-01T16:00:00.000Z",
      "partySize": 3,
      "hiker": {
        "id": 4,
        "firstName": "Anna",
        "lastName": "Neri",
        "phone": "3331234567"
      }
    }
  },
  {
    "id": 75,
    "kind": "returned",
    "hoursLate": null,
    "createdAt": "2026-11-01T19:31:05.000Z",
    "hike": {
      "id": 21,
      "destination": "Rifugio Quintino Sella",
      "route": "Via the Viso lakes",
      "passagePoints": [],
      "departureAt": "2026-11-01T07:00:00.000Z",
      "expectedReturnAt": "2026-11-01T15:00:00.000Z",
      "completedAt": "2026-11-01T19:30:40.000Z",
      "partySize": 1,
      "hiker": {
        "id": 9,
        "firstName": "Paolo",
        "lastName": "Conti",
        "phone": "3401234567"
      }
    }
  }
]
```

- **Errors:** `401 NOT_AUTHENTICATED`, `403 FORBIDDEN_ROLE` (user is not staff), `403 PASSWORD_CHANGE_REQUIRED` (the temporary password must be changed first).

**Pop-up:** while a staff member is logged in, the frontend calls this API every minute on every page. It shows a pop-up for each alert `id` it has not shown yet in that browser. A missing alert shows the hiker and their phone, the hike, how many hours late it is ("at least 6 h" for the last alert) and a link to the active hikes page (MH-21). A return alert says that the hiker is back and no follow-up action is required, with the time the hike was completed, and looks clearly different from a missing alert. A new hourly alert has a new `id`, so it shows a new pop-up. The alerts already shown are remembered in the browser, not in the database, so each staff member sees each alert once per browser. Hikers do not receive alerts.

---

## 3. API summary

| Story  | Method | Path                                             | Access    |
| ------ | ------ | ------------------------------------------------ | --------- |
| shared | POST   | `/api/v1/auth/register`                          | public    |
| shared | POST   | `/api/v1/auth/login`                             | public    |
| shared | POST   | `/api/v1/auth/logout`                            | logged in |
| shared | GET    | `/api/v1/auth/me`                                | logged in |
| shared | PUT    | `/api/v1/auth/password`                          | logged in |
| MH-07  | POST   | `/api/v1/auth/password-reset/request`            | public    |
| MH-07  | POST   | `/api/v1/auth/password-reset/confirm`            | public    |
| shared | POST   | `/api/v1/staff/employees`                        | warden    |
| shared | GET    | `/api/v1/staff/employees`                        | warden    |
| MH-01  | GET    | `/api/v1/slots?date=`                            | public    |
| MH-01  | POST   | `/api/v1/reservations`                           | hiker     |
| MH-02  | POST   | `/api/v1/slots`                                  | staff     |
| MH-02  | GET    | `/api/v1/slots/:id`                              | staff     |
| MH-03  | —      | none (email sent by `POST /api/v1/reservations`) | —         |
| MH-04  | GET    | `/api/v1/availability?date=&time=&partySize=`    | public    |
| MH-05  | —      | `requirements` in `POST /api/v1/reservations`    | hiker     |
| MH-05  | GET    | `/api/v1/reservations?date=&slotId=&status=`     | staff     |
| MH-06  | GET    | `/api/v1/me/reservations`                        | hiker     |
| MH-06  | PATCH  | `/api/v1/reservations/:id`                       | hiker     |
| MH-07  | GET    | `/api/v1/staff/hikers?q=`                        | staff     |
| MH-07  | POST   | `/api/v1/staff/reservations`                     | staff     |
| MH-08  | POST   | `/api/v1/reservations/:id/cancel`                | hiker     |
| MH-09  | POST   | `/api/v1/slots/copy-week`                        | staff     |
| MH-10  | PUT    | `/api/v1/slots/:id/menu`                         | staff     |
| MH-10  | GET    | `/api/v1/staff/menus`                            | staff     |
| MH-11  | —      | `menu` in `GET /api/v1/slots?date=`              | public    |
| MH-12  | GET    | `/api/v1/staff/occupancy?from=&to=`              | staff     |
| MH-20  | GET    | `/api/v1/predefined-hikes`                       | hiker     |
| MH-20  | POST   | `/api/v1/hikes`                                  | hiker     |
| MH-20  | GET    | `/api/v1/me/hikes`                               | hiker     |
| MH-21  | GET    | `/api/v1/staff/hikes/active`                     | staff     |
| MH-22  | POST   | `/api/v1/hikes/:id/complete`                     | hiker     |
| MH-23  | —      | `partySize`, `partyMembers` in `POST /api/v1/hikes` | hiker  |
| MH-23  | PUT    | `/api/v1/hikes/:id/party`                        | hiker     |
| MH-24  | GET    | `/api/v1/staff/hike-alerts`                      | staff     |
| MH-24  | —      | email to the wardens, sent by the alert job      | —         |
