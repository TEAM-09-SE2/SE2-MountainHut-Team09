# Mountain Hut — Database Organization

The schema source of truth is [`App/docker/postgres/schema.sql`](../App/docker/postgres/schema.sql). Apply it to a new, empty database. Running it again is harmless, because it only uses `CREATE TABLE IF NOT EXISTS`, `CREATE UNIQUE INDEX IF NOT EXISTS` and `CREATE OR REPLACE VIEW`, but it is not a migration runner: an existing table is skipped as it is, so it does not get the new columns or constraints. Local development uses PostgreSQL, not MySQL; Docker is optional.

This guide describes the schema used by the Mountain Hut application.

For a new disposable development database, initialize from the current schema. For an existing database whose data must be retained, compare the schemas and apply a reviewed migration separately; the application provides no migration runner. Recreating a Docker volume or database loses its data and is only appropriate for a disposable setup. `seed.sql` is optional development data and starts with `TRUNCATE ... RESTART IDENTITY CASCADE`; do not apply it to a database whose contents must be preserved.

## 1. Database

The database has 11 tables and 1 view.

### 1.1 `app_user`

Stores all users: registered users who log in, and temporary hikers entered by staff (MH-07) who cannot log in. The role tells hikers, employees and wardens apart.

| Column                    | Type            | Constraints                                                           | Description                                                                                |
| ------------------------- | --------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `id`                      | `SERIAL`        | PK                                                                    | Identifier                                                                                 |
| `email`                   | `VARCHAR(255)`  | UNIQUE; NOT NULL unless `is_temporary`                                | Login email, also used for the confirmation (MH-03); NULL for temporary hikers             |
| `password_hash`           | `VARCHAR(64)`   | NOT NULL unless `is_temporary`                                        | Password hash (never in plain text); NULL for temporary hikers                             |
| `salt`                    | `VARCHAR(32)`   | NOT NULL unless `is_temporary`                                        | Salt; NULL for temporary hikers                                                            |
| `first_name`              | `VARCHAR(100)`  | NOT NULL                                                              | First name                                                                                 |
| `last_name`               | `VARCHAR(100)`  | NOT NULL                                                              | Last name                                                                                  |
| `phone`                   | `VARCHAR(10)`   |                                                                       | Phone number, optional                                                                     |
| `emergency_contact_name`  | `VARCHAR(100)`  | CHECK: NULL if and only if `emergency_contact_phone` is NULL          | Full name of the emergency contact, optional (hikers only)                                 |
| `emergency_contact_phone` | `VARCHAR(10)`   | CHECK: NULL if and only if `emergency_contact_name` is NULL           | Phone number of the emergency contact, optional (hikers only)                              |
| `notes`                   | `VARCHAR(1000)` |                                                                       | Free notes given by the hiker at registration, optional (hikers only)                      |
| `must_change_password`    | `BOOLEAN`       | NOT NULL, default `false`                                             | `true` while the user still has a temporary password set by the warden or by staff (MH-07) |
| `is_temporary`            | `BOOLEAN`       | NOT NULL, default `false`                                             | `true` for a temporary hiker entered by staff with minimal info (MH-07)                    |
| `role`                    | `VARCHAR(20)`   | NOT NULL, default `'hiker'`, CHECK in (`hiker`, `employee`, `warden`) | Role                                                                                       |
| `created_at`              | `TIMESTAMPTZ`   | NOT NULL, default `now()`                                             | Registration date                                                                          |

The emergency contact is stored as a pair: name and phone are either both set or both NULL. `emergency_contact_name`, `emergency_contact_phone` and `notes` are filled only for hikers; for `employee` and `warden` they stay NULL. This "hikers only" rule is applied by the backend, not by a database constraint.

A CHECK constraint keeps the two kinds of users consistent:

- regular user (`is_temporary = false`): `email`, `password_hash` and `salt` are NOT NULL;
- temporary hiker (`is_temporary = true`): `role = 'hiker'`, `email`, `password_hash` and `salt` are NULL, `must_change_password = false`.

```sql
CHECK (
  (is_temporary = false AND email IS NOT NULL AND password_hash IS NOT NULL AND salt IS NOT NULL)
  OR
  (is_temporary = true AND role = 'hiker' AND email IS NULL AND password_hash IS NULL
   AND salt IS NULL AND must_change_password = false)
)
CHECK ((emergency_contact_name IS NULL) = (emergency_contact_phone IS NULL))
```

`email` stays UNIQUE: PostgreSQL allows several NULL values in a UNIQUE column, so many temporary hikers without email are fine.

`first_name` and `last_name` are required for everybody, temporary hikers included.

Hikers are created in three ways:

- they register themselves on the web;
- staff create a full hiker account while entering a reservation (MH-07): random temporary password and `must_change_password = true`, like employees; after the first login and password change it is a normal account;
- staff create a temporary hiker while entering a reservation (MH-07): only first name, last name and optional phone. A temporary hiker cannot log in and can never be turned into a full account.

Temporary hikers are not deleted: their reservations keep pointing to them and staff can find them again for a later booking.

Wardens create employees (`role = 'employee'`) with a temporary password and `must_change_password = true`. The flag clears when the employee changes their password or completes email recovery.

Staff (`employee` and `warden`) can read every hiker column except `password_hash` and `salt`, which never leave the backend. The notes may contain personal or health information (e.g. allergies), so they are shown only to the hiker and to staff.

### 1.2 `slot`

A meal service time slot. Start time and duration are free, and the same meal can have several slots (MH-02).

| Column       | Type          | Constraints                         | Description                 |
| ------------ | ------------- | ----------------------------------- | --------------------------- |
| `id`         | `SERIAL`      | PK                                  | Identifier                  |
| `start_at`   | `TIMESTAMPTZ` | NOT NULL                            | Slot start                  |
| `end_at`     | `TIMESTAMPTZ` | NOT NULL, CHECK `end_at > start_at` | Slot end                    |
| `created_by` | `INTEGER`     | FK → `app_user(id)`                 | Staff member who created it |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()`           | Creation date               |
| `menu`       | `VARCHAR(5000)` |                                   | Menu of the slot in Markdown (MH-10); NULL if not defined yet |

The API stores the menu trimmed and never as an empty string: an empty menu is NULL. PostgreSQL counts the `VARCHAR(5000)` length in characters, so it matches the API limit of 5,000 Unicode code points.

Each slot has its own copy of the menu (MH-10). Copying a week (MH-09) leaves `menu` NULL in the new slots, unless staff ask to copy the menus too. Reusing a previous menu copies its text into the new slot, so changing it later does not affect the slots that used it before. Previous menus are read from the `menu` column of the other slots, so no separate menu table is needed.

### 1.3 `slot_table`

The tables of a slot. Each slot has its own layout, because the requirements say it can change between lunch and dinner or with the weather. To reuse the list of another slot, its rows are copied.

| Column         | Type      | Constraints                                 | Description        |
| -------------- | --------- | ------------------------------------------- | ------------------ |
| `id`           | `SERIAL`  | PK                                          | Identifier         |
| `slot_id`      | `INTEGER` | NOT NULL, FK → `slot(id)` ON DELETE CASCADE | Slot it belongs to |
| `table_number` | `INTEGER` | NOT NULL, UNIQUE with `slot_id`             | Table number       |
| `seats`        | `INTEGER` | NOT NULL, CHECK `> 0`                       | Seats at the table |

MH-09 copies a whole week the same way: for every slot of the source week a new `slot` row is created and its `slot_table` rows are copied. When a target week is replaced, its slots are deleted and their `slot_table` rows go with them (`ON DELETE CASCADE`). `reservation.slot_id` has no `ON DELETE CASCADE`, so the database itself refuses to delete a slot that has reservations, cancelled ones included; the backend checks this first and answers `409`.

### 1.4 `reservation`

A hiker's booking for a slot (MH-01).

| Column                 | Type          | Constraints                                                                | Description                                                                                         |
| ---------------------- | ------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `id`                   | `SERIAL`      | PK                                                                         | Identifier                                                                                          |
| `hiker_id`             | `INTEGER`     | NOT NULL, FK → `app_user(id)`                                              | Who booked                                                                                          |
| `slot_id`              | `INTEGER`     | NOT NULL, FK → `slot(id)`                                                  | Booked slot                                                                                         |
| `party_size`           | `INTEGER`     | NOT NULL, CHECK `> 0`                                                      | Number of people                                                                                    |
| `status`               | `VARCHAR(20)` | NOT NULL, default `'confirmed'`, CHECK in (`confirmed`, `cancelled`)       | Status; `cancelled` after a cancellation (MH-08)                                                    |
| `created_at`           | `TIMESTAMPTZ` | NOT NULL, default `now()`                                                  | Booking date                                                                                        |
| `confirmation_sent_at` | `TIMESTAMPTZ` |                                                                            | When the confirmation email was sent (MH-03); NULL if not sent                                      |
| `updated_at`           | `TIMESTAMPTZ` |                                                                            | Time of the last change by the hiker (MH-06); NULL if never changed                                 |
| `created_by`           | `INTEGER`     | FK → `app_user(id)`                                                        | Staff member who entered the reservation for the hiker (MH-07); NULL if the hiker booked on the web |
| `cancelled_at`         | `TIMESTAMPTZ` | CHECK: NOT NULL if and only if `status = 'cancelled'`                      | When the booking was cancelled (MH-08); NULL if not cancelled                                       |
| `cancelled_by`         | `INTEGER`     | FK → `app_user(id)`; CHECK: NOT NULL if and only if `status = 'cancelled'` | Who cancelled: the hiker of the booking (MH-08); NULL if not cancelled                              |

```sql
CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
CHECK ((status = 'cancelled') = (cancelled_by IS NOT NULL))
```

A cancelled booking always has both `cancelled_at` and `cancelled_by`, and a confirmed booking has neither. Foreign keys ensure these user IDs exist, not that they have a particular role. MH-07 validates the reservation creator as staff. MH-08 checks cancellation authorization in the API: only the hiker who owns the booking can cancel it, so `cancelled_by` is always equal to `hiker_id`. Staff cannot cancel bookings.

MH-08 retains cancelled bookings and their seat/requirement rows as history. The schema and availability view already support this: non-confirmed reservations do not consume seats. Seeded cancelled rows set both cancellation fields, with `cancelled_by` pointing to the hiker, to satisfy the constraints.

The schema has no unique constraint for one confirmed reservation per hiker/slot, and no constraint that sums seat allocations against capacity. Booking services enforce both rules under slot-row locks. Direct SQL writes must preserve these invariants too.

### 1.5 `reservation_seat`

How many seats of which table a booking uses. A party can be spread over several tables (e.g. 2 + 3 + 1) and a table can be shared by several bookings.

| Column           | Type      | Constraints                                                     | Description                                                                                                                                                |
| ---------------- | --------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reservation_id` | `INTEGER` | PK (with `slot_table_id`), FK → `reservation` ON DELETE CASCADE | Booking                                                                                                                                                    |
| `slot_table_id`  | `INTEGER` | PK (with `reservation_id`), FK → `slot_table`                   | Table used                                                                                                                                                 |
| `slot_id`        | `INTEGER` | NOT NULL                                                        | Slot shared by table and booking: the composite FKs `(reservation_id, slot_id)` and `(slot_table_id, slot_id)` prevent assigning a table from another slot |
| `seats`          | `INTEGER` | NOT NULL, CHECK `> 0`                                           | Seats taken at that table                                                                                                                                  |

The composite foreign key `(reservation_id, slot_id)` has no `ON UPDATE CASCADE`. When a booking moves to another slot (MH-06), its `reservation_seat` rows must be deleted before `reservation.slot_id` is updated, then the new rows are inserted. The foreign keys do not need to change.

### 1.6 `reservation_requirement`

Dietary restrictions and allergies of a booking (MH-05). Each row concerns a subset of the party; a booking can have none or several.

| Column           | Type           | Constraints                                        | Description                                            |
| ---------------- | -------------- | -------------------------------------------------- | ------------------------------------------------------ |
| `id`             | `SERIAL`       | PK                                                 | Identifier                                             |
| `reservation_id` | `INTEGER`      | NOT NULL, FK → `reservation(id)` ON DELETE CASCADE | Booking it belongs to                                  |
| `people_count`   | `INTEGER`      | NOT NULL, CHECK `> 0`                              | How many people of the party this requirement concerns |
| `has_allergies`  | `BOOLEAN`      | NOT NULL, default `false`                          | `true` if special care is needed during preparation    |
| `description`    | `VARCHAR(500)` | NOT NULL, CHECK `length(trim(description)) > 0`    | Details, e.g. "Vegan, peanut allergy"                  |

The sum of `people_count` of a booking must not exceed its `party_size`. This rule spans several rows, so the backend checks it inside the booking transaction rather than with a constraint. Requirements are written when the booking is created and replaced as a whole when the hiker changes them (MH-06).

Example: a party of 6 with three requirements.

| `people_count` | `has_allergies` | `description`         |
| -------------- | --------------- | --------------------- |
| 1              | `true`          | Vegan, peanut allergy |
| 1              | `true`          | Shellfish allergy     |
| 2              | `false`         | Vegetarian            |

### 1.7 `password_reset_token`

Single-use tokens for password recovery via email (MH-07). Only the hash of the token is stored; the token itself is only in the email link.

| Column       | Type          | Constraints                                     | Description                                   |
| ------------ | ------------- | ----------------------------------------------- | --------------------------------------------- |
| `id`         | `SERIAL`      | PK                                              | Identifier                                    |
| `user_id`    | `INTEGER`     | NOT NULL, FK → `app_user(id)` ON DELETE CASCADE | User who asked for the reset                  |
| `token_hash` | `VARCHAR(64)` | NOT NULL, UNIQUE                                | SHA-256 hash of the token sent by email       |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL                                        | Expiry set by the service to 24 hours after token creation; not a schema default |
| `used_at`    | `TIMESTAMPTZ` |                                                 | When the token was used; NULL if not used yet |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()`                       | Creation date                                 |

A token is valid while `used_at` is NULL and `expires_at` is in the future. When a password is reset, all the valid tokens of that user are marked as used.

`requestPasswordReset` generates 32 random bytes, encodes them as a 64-character hexadecimal token, and stores its SHA-256 hash. The raw token exists in the emailed frontend URL, not in the database. The repository uses the database clock for expiry checks. Creating a new token does not invalidate older links immediately.

Token creation locks the user row before inserting. Reset confirmation locks that same user row, rechecks the presented token and expiry, and atomically updates the password hash/salt, clears `must_change_password`, and marks unexpired unused tokens as used. This serializes concurrent confirmations and prevents the presented token from being consumed twice. Expired rows are retained; no scheduled token cleanup is implemented.

### 1.8 `hike`

A hike registered by a hiker before departure (MH-20), so the hut knows where to look if the hiker does not return as expected.

| Column           | Type            | Constraints                                       | Description                                                   |
| ---------------- | --------------- | ------------------------------------------------- | ------------------------------------------------------------- |
| `id`             | `SERIAL`        | PK                                                | Identifier                                                    |
| `hiker_id`       | `INTEGER`       | NOT NULL, FK → `app_user(id)`                     | Hiker who registered the hike                                 |
| `destination`    | `VARCHAR(200)`  | NOT NULL, CHECK `length(trim(destination)) > 0`   | Destination name, e.g. "Monviso summit"                       |
| `route`          | `VARCHAR(1000)` | NOT NULL, CHECK `length(trim(route)) > 0`         | Text description of the route, e.g. "via the Chiaretto lake"  |
| `passage_points` | `TEXT[]`        | NOT NULL, default `'{}'`                          | Intermediate passage points in order, e.g. `{"Viso Mozzo"}`; empty if none |
| `departure_at`   | `TIMESTAMPTZ`   | NOT NULL                                          | Planned departure date and time                               |
| `expected_return_at` | `TIMESTAMPTZ` | NOT NULL, CHECK `expected_return_at > departure_at` | Expected return date and time                              |
| `created_at`     | `TIMESTAMPTZ`   | NOT NULL, default `now()`                         | Registration time                                             |
| `completed_at`   | `TIMESTAMPTZ`   |                                                   | When the hiker marked the hike as completed (MH-22); NULL if not completed |
| `party_size`     | `INTEGER`       | CHECK `party_size > 0`                            | Number of people on the hike, the registering hiker included (MH-23); NULL if not given |

`departure_at` and `expected_return_at` are required by the course clarification on MH-20: the expected return time is what lets the hut tell that a hiker has not returned as expected. The CHECK keeps the return after the departure. Two rules are not constraints, so the backend checks them when the hike is registered: the departure must be in the future (it depends on the current time), and the hike must not overlap another hike of the same hiker (issue 62).

The passage points are a PostgreSQL array, because they are only a short ordered list of names that is always read and written together with the hike. The limits on the list (at most 20 points, each 1–100 characters) are checked by the backend. Only hikers register hikes; the role is checked by the API, not by the foreign key.

`completed_at` is set once, with the database clock, when the hiker marks the hike as completed (MH-22), and never changed again. If it is before `departure_at`, the hike was cancelled before it started, following the course clarification on MH-22. The API derives the `status` of a hike (`planned`, `in_progress`, `completed`, `cancelled`) from `departure_at`, `completed_at` and `now()`, and `overdue` also from `expected_return_at`, so no status column is stored. No CHECK compares `completed_at` with the other times, because a hike can be completed at any time.

MH-21 adds no column: a hike is active when `departure_at <= now()` and `completed_at` is NULL, it is overdue when also `expected_return_at <= now()`, and missing (MH-24) when also `expected_return_at + interval '2 hours' <= now()`. They are computed when staff read the list, so no status column or scheduled job is needed. The list is ordered by `expected_return_at, id`. The hiker's name and phone are read from `app_user` with a join on `hiker_id`; the emergency contact, the notes and the `hike_party_member` rows are not read, because giving them to the warden is MH-25.

### 1.9 `predefined_hike`

The predefined hikes the hiker can start from (MH-20). Choosing one copies its values into the form; the `hike` row saved is independent, so it has no foreign key to this table.

| Column           | Type            | Constraints                                       | Description                         |
| ---------------- | --------------- | ------------------------------------------------- | ----------------------------------- |
| `id`             | `SERIAL`        | PK                                                | Identifier                          |
| `destination`    | `VARCHAR(200)`  | NOT NULL, CHECK `length(trim(destination)) > 0`   | Destination name                    |
| `route`          | `VARCHAR(1000)` | NOT NULL, CHECK `length(trim(route)) > 0`         | Text description of the route       |
| `passage_points` | `TEXT[]`        | NOT NULL, default `'{}'`                          | Intermediate passage points, in order |

The rows are inserted by `seed.sql`, which the release image and `docker-compose.dev.yml` load. A database created only from `schema.sql` (for example with `docker-compose.yml` alone, or the isolated test schema) has no predefined hikes, and the page then asks the hiker to enter the hike. There is no API to change them.

### 1.10 `hike_party_member`

The other members of the party of a hike whose details the hiker knows (MH-23). The registering hiker is not a row of this table. A hike can have no members, or fewer members than `party_size - 1`, because the details can be partial.

| Column       | Type           | Constraints                                     | Description                                  |
| ------------ | -------------- | ----------------------------------------------- | -------------------------------------------- |
| `id`         | `SERIAL`       | PK                                              | Identifier; also keeps the order in which the members were sent |
| `hike_id`    | `INTEGER`      | NOT NULL, FK → `hike(id)` ON DELETE CASCADE     | Hike the member takes part in                |
| `first_name` | `VARCHAR(100)` | NOT NULL, CHECK `length(trim(first_name)) > 0`  | First name                                   |
| `last_name`  | `VARCHAR(100)` | NOT NULL, CHECK `length(trim(last_name)) > 0`   | Last name                                    |
| `phone`      | `VARCHAR(10)`  |                                                 | Phone number, optional                       |

Party members are a separate table, not an array like the passage points, because each member has several fields. They are not rows of `app_user`: they have no account and cannot log in. Two rules span several rows or tables, so the backend checks them when the hike is registered and when the party is replaced (MH-23), not a constraint: the number of members must be at most `party_size - 1`, and members can be given only when `party_size` is not NULL. `party_size` has no upper limit, because neither the story nor its clarifications give one. Names are saved trimmed; the backend refuses NUL characters, which PostgreSQL does not accept in text. Hikes are never deleted; the `ON DELETE CASCADE` only keeps the members from being left without their hike.

### 1.11 `hike_alert`

The alerts about missing hikers (MH-24). A hike that is not completed 2 hours after `expected_return_at` gets a **missing** alert, then one more every hour until 6 hours late. If the hiker then completes the hike, it gets one **returned** alert, following the course clarification on MH-24. Each row is one alert, shown as a pop-up to staff and emailed to the wardens.

| Column          | Type          | Constraints                                          | Description                                                   |
| --------------- | ------------- | ---------------------------------------------------- | ------------------------------------------------------------- |
| `id`            | `SERIAL`      | PK                                                   | Identifier; the frontend uses it to show each pop-up once     |
| `hike_id`       | `INTEGER`     | NOT NULL, FK → `hike(id)` ON DELETE CASCADE          | Hike the alert is about                                       |
| `kind`          | `VARCHAR(10)` | NOT NULL, CHECK in (`missing`, `returned`)           | `missing` while the hiker is late, `returned` when a missing hiker has completed the hike |
| `hours_late`    | `INTEGER`     | CHECK: `BETWEEN 2 AND 6` for `missing`, NULL for `returned` | Whole hours passed since `expected_return_at` when a missing alert was created |
| `created_at`    | `TIMESTAMPTZ` | NOT NULL, default `now()`                            | When the alert was created                                    |
| `email_sent_at` | `TIMESTAMPTZ` |                                                      | When the email to the wardens was sent; NULL if not sent yet or sending failed |

```sql
CHECK ((kind = 'missing' AND hours_late BETWEEN 2 AND 6) OR (kind = 'returned' AND hours_late IS NULL))
CREATE UNIQUE INDEX hike_alert_missing_unique ON hike_alert (hike_id, hours_late) WHERE kind = 'missing';
CREATE UNIQUE INDEX hike_alert_returned_unique ON hike_alert (hike_id) WHERE kind = 'returned';
```

The two partial unique indexes make each alert happen once: at most one missing alert per hike and `hours_late`, and at most one returned alert per hike. The job inserts with `ON CONFLICT DO NOTHING`, so a restart of the server never creates the same alert twice. When several alerts of a hike are due at once (the server was down or not reachable), the job inserts only the highest `hours_late`, so some values can be skipped; the course clarification on MH-24 allows a single notification in this case.

Alerts are kept as history after the hike is completed. Whether a hike is still missing is not stored: it is computed from `hike.completed_at` and `expected_return_at`, as in MH-21, so a completed hike stops getting missing alerts without updating this table. A returned alert is created only for a completed hike that already has a missing alert, so a hike completed in time or cancelled never gets one.

### 1.12 View `slot_table_free`

Computes the free seats left at each table, counting only `confirmed` bookings, so the seats of a cancelled booking (MH-08) are free again. It is the basis of the availability check (MH-04) and of the occupancy view for staff (MH-12).

| Column          | Type      | Description  |
| --------------- | --------- | ------------ |
| `slot_id`       | `INTEGER` | Slot         |
| `slot_table_id` | `INTEGER` | Table        |
| `table_number`  | `INTEGER` | Table number |
| `seats`         | `INTEGER` | Total seats  |
| `free_seats`    | `BIGINT`  | Free seats   |

MH-12 adds no table, column or view. The booked seats of a table are `seats - free_seats`; the totals of a slot are the sums over its tables, and the number of bookings of a slot is the count of its `confirmed` rows in `reservation`. Both are read in a single query, so they come from the same snapshot. The period is filtered on `(s.start_at AT TIME ZONE 'Europe/Rome')::date BETWEEN from AND to`, like the other day filters, so the days of the daylight saving change are handled correctly, and the slots are ordered by `start_at, id`.

## Transactions and local verification

- MH-01 and MH-07 lock a slot before checking confirmed duplicates and reading free seats. MH-07 creates the new hiker, reservation, seats, and requirements in the same transaction; a failure rolls all of them back.
- MH-06 locks the owned booking and involved slots in ascending ID order. Moving a booking deletes its old seat rows before changing `slot_id`, then inserts the new allocation to satisfy the composite foreign keys.
- MH-09 first takes the slot-creation advisory lock of MH-02, so it never runs together with a slot creation or another copy, then locks the slots of the source week and of the target weeks with one `FOR UPDATE` in ascending `id` order, checks that the target slots have no reservations, deletes them and creates the copies in one transaction. MH-01 and MH-07 take the same slot-row lock, so a booking cannot be made on a slot while it is being replaced. A slot belongs to the week in which it starts.
- Lock order, to avoid deadlocks: the slot-creation advisory lock always comes before any slot row lock (MH-02 slot creation and table copy, MH-09), and when an operation locks several slot rows it locks them in ascending `id` order (MH-06 booking change, MH-09). MH-01, MH-07 and MH-10 lock a single slot.
- MH-10 locks the slot row with `SELECT ... FOR UPDATE`, the same lock as MH-01 and MH-07, so a menu save waits for a booking on that slot to finish. After the lock it updates `menu` only if `start_at > clock_timestamp()`, so a save that waited past the start of the slot is refused. The list of previous menus groups the slots with `DISTINCT ON (menu COLLATE "C")`, so two menus are the same only if their bytes are equal.
- MH-12 only reads: it takes no lock and does not wait for bookings, which can change the numbers right after the read.
- Staff reservation listing uses a read-only repeatable-read transaction so booking, table, and requirement queries share a snapshot.
- Confirmation/update email sends happen after booking transactions commit and release their clients. SMTP failure does not roll back a reservation.
- MH-20 registers a hike in one transaction that first takes a transaction advisory lock for the hiker (`pg_advisory_xact_lock(hashtext('hike-overlap'), hiker_id)`). Two registrations of the same hiker run one after the other, so two overlapping hikes sent at the same time cannot both be saved. A single statement then checks the departure against `now()` and the overlap, and inserts the hike only if both pass. Since MH-22, a completed hike takes part in the overlap check only until it was completed: its interval is `[departure_at, LEAST(expected_return_at, completed_at))`, which is empty for a cancelled hike.
- MH-23 inserts the `hike` row and its `hike_party_member` rows in the same MH-20 transaction, after the hiker's advisory lock: if a member is not valid or the hike overlaps, nothing is saved.
- MH-23 replaces the party of a hike in one transaction. It locks the hike row with `SELECT ... FOR UPDATE` and refuses the change if `completed_at` is set or `departure_at <= now()`. It then updates `party_size`, deletes the hike's `hike_party_member` rows and inserts the new ones. If the hiker completes the hike (MH-22) at the same moment, the two requests run one after the other, so a completed hike is never changed. Members get new ids at each change.
- MH-22 completes a hike with a single `UPDATE ... SET completed_at = now() WHERE id = $1 AND hiker_id = $2 AND completed_at IS NULL`. Two concurrent requests cannot both complete the hike: the second one updates no row and gets `409`. Completing a hike only shortens its interval, so it does not need the MH-20 advisory lock: at worst a registration running at the same moment still sees the old interval and is refused, and the hiker can send it again.
- MH-21 only reads the hikes, with the database clock, and takes no lock.
- The MH-24 alert job runs every minute. A run first takes a session advisory lock with `pg_try_advisory_lock(hashtext('hike-alert-job'))` and releases it when it ends; if the lock is already taken, another run (also of another server process) is in progress and this run is skipped. So two runs never send the same email. One statement selects the hikes with `completed_at IS NULL` and `expected_return_at + interval '2 hours' <= now()`, computes `hours_late` as the whole hours since `expected_return_at`, capped at 6, and inserts the missing alerts with `ON CONFLICT DO NOTHING`. A second statement inserts a `returned` alert for each hike with `completed_at IS NOT NULL` that has a `missing` alert, again with `ON CONFLICT DO NOTHING`. The emails are sent after the commit, as for bookings, for the latest `missing` alert of each hike that is still missing and for every `returned` alert, when `email_sent_at IS NULL`, so an email that failed is retried at the next run; `email_sent_at` is updated for each email sent. A hike completed (MH-22) while the job runs gets at most one more missing alert, followed by its returned alert at the next run.
- The [isolated test runner](testing.md#backend) applies this schema to a temporary search path and drops that schema when it finishes. It does not require seed data.
