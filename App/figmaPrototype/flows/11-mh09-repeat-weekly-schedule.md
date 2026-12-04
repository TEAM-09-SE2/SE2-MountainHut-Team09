# 11 - MH-09 Repeat a weekly schedule

Design task: **MH-180**. Actors: employees and the warden.

## Screens and flow

1. From the [weekly schedule](../exports/screens/FirstDesignPrototype/04-PianificazioneSettimanale.jpg), staff open **Repeat week**.
2. In the [week selection](../exports/screens/FirstDesignPrototype/28-RipetiSettimana.svg) they choose the week to copy, the first target Monday and the number of consecutive weeks.
3. The [summary](../exports/screens/FirstDesignPrototype/32-ConfermaRipetizione.svg) names the weeks involved and asks for an explicit confirmation. **Back to the choices** keeps the selection; **Cancel** returns to the schedule without changes.
4. After confirmation, a success message states the weeks created and the slots replaced, with a link to the schedule. Success is shown only once the save is confirmed.

## States and error prevention

- Errors appear next to the fields: an invalid date or one that is not a Monday, a target that is not in the future or that includes the source week, a number of weeks out of range. A source week without slots cannot be copied.
- A target slot with bookings, even cancelled ones, blocks the whole copy. The page names the week involved when it is known, keeps the choices and lets staff change them. An overlap at the edge of a week or a network error also produces an explicit message, never a success.
- Before confirmation, staff are warned that the existing slots in the target weeks will be replaced. The operation is atomic: if a check fails, nothing changes.
- The copy includes days, local times and tables, never bookings. Menus are not copied by default; the `copyMenus` option copies them. Each new slot can then be changed on its own, and menus are managed in [MH-10](./12-mh10-define-menus.md).
- While saving, the page shows a loading state and prevents duplicate confirmations. On small screens the cards stack in one column; tab order, labels, text errors and focus follow the visual order.

The rules above, including the limit of 12 weeks, are defined in the [MH-09 API contract](../../../documentation/api.md#mh-09--repeat-a-weekly-schedule). The flow is implemented in the **Copy a week** tab of the slot capacity page (`/staff/slots?mode=copy`), as described in the [MH-09 story guide](../../../documentation/stories_detail/MH-09-repeat-a-weekly-schedule.md).
