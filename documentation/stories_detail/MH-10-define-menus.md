# MH-10 - Define menus

- **Business value:** 940
- **Requirement source:** MH-10 (shared course requirements)

## User story

As an employee, I want to specify the menus for the defined slots, so that hikers know when the hut is providing the service.

## Purpose and scope

Employees and the warden write the menu of each meal slot defined in [MH-02](MH-02-define-slot-capacity.md). A menu is free text with basic formatting. To save time, staff can start from a menu written before, change it and save it for another slot.

Showing the menus to hikers and visitors is [MH-11](../api.md#mh-11--view-meal-details). Copying the menus together with a weekly schedule is the `copyMenus` option of [MH-09](../api.md#mh-09--repeat-a-weekly-schedule).

## Rules

The course clarifications (shared repository issues 39 and 59) set these rules:

- **Free text with basic formatting:** bold, italic, item lists and sub-items. The text is stored as Markdown limited to `**bold**`, `*italic*`, `- item` and sub-items indented by two spaces. `\*` shows a literal asterisk.
- **Reuse:** a previous menu can be reused and changed. Reusing copies the text into the slot being edited.
- **One copy per slot:** each slot keeps its own copy of the menu. Changing or removing the menu of one slot never changes another slot, even when both had the same text.
- **Until the slot starts:** a menu can be set, changed or removed only before its slot starts. After the start it stays as hikers saw it, and the menus of past slots stay fixed.
- **Length:** at most 5,000 Unicode code points after trimming the leading and trailing whitespace. For the API, `null` or an empty text removes the menu; the page uses an explicit "Remove menu" button instead.

## Actors and access control

- `employee` and `warden`: all the operations below.
- Hikers and visitors: no access to these operations. The UI route `/staff/menus` is guarded for `employee` and `warden`.

## API contract

| API | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/slots/:id` | staff | Read a slot, including its `menu` (`null` when not defined) |
| `PUT /api/v1/slots/:id/menu` | staff | Save the menu of one slot; `null` or an empty text removes it |
| `GET /api/v1/staff/menus` | staff | List the different menus written so far, the most recently used first |

`PUT` answers `422 SLOT_STARTED` once the slot has started and `404 SLOT_NOT_FOUND` for an unknown slot. Full formats and errors are in the [API documentation](../api.md#mh-10--define-menus).

## Data model and concurrency

The menu is the `slot.menu` column (`VARCHAR(5000)`, NULL when not defined); see [database.md](../database.md). There is no separate menu table: previous menus are the distinct `menu` values of the slots.

`PUT` locks the slot row with `SELECT ... FOR UPDATE`, then updates the menu only if `start_at` is still later than the database clock. The time is checked after the lock is acquired, so a save that waited for the lock is still refused once the slot has started. Bookings (MH-01, MH-07) take the same row lock, so a menu save and a booking on the same slot run one after the other.

`GET /api/v1/staff/menus` groups the slots by the exact menu text (`DISTINCT ON (menu COLLATE "C")`), so menus that differ only by case, spaces or accents are listed separately.

## Frontend behavior

The **Menus** page (`/staff/menus`) is reached from the staff home page ("Define menus") and the navbar.

- **Day and slot:** staff choose a day; the page lists its slots with their status (menu set, no menu yet, or started). The page opens the slot named in the URL, else the first slot that has not started, else the first slot. The day and slot are kept in the URL (`?date=YYYY-MM-DD&slot=<id>`). Times are shown in hut time (Europe/Rome).
- **Editor:** a text area with buttons for bold, italic, list item and sub-item (also Ctrl/Cmd+B and Ctrl/Cmd+I; on bold or italic text they remove the formatting). "List item" puts the selected lines at the first level and "Sub-item" moves them one level deeper; there is no button to go up a single level. Enter inside an item starts a new item at the same level, and Enter on an empty item ends the list; an empty item is not shown. A character counter shows the 5,000 limit; a longer text keeps the text and cannot be saved.
- **Preview:** next to the editor (below it on small screens), the formatted menu or "Menu not available yet" when it is empty.
- **Use a previous menu:** a dialog lists the menus from `GET /api/v1/staff/menus` with the date and time of the last slot that used them. Choosing one copies the text into the editor; nothing is saved until "Save menu". If the editor has unsaved changes, the dialog asks before replacing them.
- **Save, remove, discard:** "Save menu" saves only the selected slot. "Remove menu" and "Discard changes" ask for confirmation. With unsaved changes, the page asks before changing slot or day, following a link of the app (navbar, "Back to home") and closing or reloading the tab. The browser's Back button is not covered, because the app uses `BrowserRouter`, which has no navigation blocker.
- **Changing day during a write.** A pending day change waits until the save or removal finishes and any open dialog closes. If a failed write leaves changes in the editor, the page asks for confirmation before changing the day. Write responses apply to the slot that was saved or cleared.
- **Started slots:** a slot that has started is read-only and shows its menu. If it starts while staff are editing (browser timer or `422 SLOT_STARTED`), the page explains why the menu was not saved and keeps the text so it can be copied.
- **Errors:** a failed save or removal keeps the text in the editor. A network or server error says that the menu was not saved, and "Save menu" stays available to try again. `400` says that the text is too long or contains characters that cannot be saved; `401` says that the menu was not saved and offers a login link; `403` says that only staff can manage menus; `404` says that the slot no longer exists and offers "Reload day".
- **Loading a day:** the page reads the slots of the day with `GET /api/v1/slots?date=`, then the menu of each slot with `GET /api/v1/slots/:id`, because the public list has no `menu` yet. If one of these requests fails, the whole day shows an error with "Retry", except for `401`, which offers a login link, and `403`. Once MH-11 adds `menu` to the public list, the page can use that single request.
- **No HTML:** the menu is rendered with React text nodes only, never as HTML. Anything other than the formatting above is shown as typed, so a menu cannot inject code into the page. MH-11 can reuse the same renderer.

## Implementation

- Routes/controllers: `App/backend/src/routes/slot.routes.js`, `App/backend/src/routes/staff.routes.js`, `App/backend/src/controllers/slot.controllers.js`
- Business logic and persistence: `App/backend/src/services/slot.service.js`, `App/backend/src/database/slot.repository.js`
- UI: `App/frontend/src/pages/StaffMenus.jsx`; components in `App/frontend/src/components/menu/` (`MenuEditor.jsx`, `MenuMarkdown.jsx`, `PreviousMenusDialog.jsx`, `menuErrors.js`); `App/frontend/src/components/common/ConfirmDialog.jsx` and `ModalDialog.jsx`
- Formatting rules and limit: `App/frontend/src/utils/menuFormat.js`
- API calls: `App/frontend/src/services/menuApi.js` (the day's slots come from `fetchSlotsByDate` in `reservationApi.js`)
- API reference: [API documentation](../api.md#mh-10--define-menus)

## Verification

- The frontend integration suite covers staff access, menu reuse, saving and removal, read-only slots, changing the day while a save is pending, and errors: `400`, `401`, `403`, `404` with "Reload day", `422`, `500`, a failed removal, and a failed day load with "Retry". [Staff menu integration tests](../../App/frontend/tests/integration/api/StaffMenus.test.jsx), [error message tests](../../App/frontend/tests/unit/components/menuErrors.test.js)
- The backend integration and end-to-end tests cover menu writes and reads, staff permissions, the Unicode limit, and the slot-start cutoff. [Repository and service tests](../../App/backend/tests/integration/repository_and_service/menu_test.js), [end-to-end tests](../../App/backend/tests/e2e/menu_test.js)
- The test commands and results for the integrated story are recorded in the [testing guide](../testing.md#latest-validation).
