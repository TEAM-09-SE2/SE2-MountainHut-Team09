# 16 - MH-21 View active hikes

Design task: **MH-256**, under story **MH-242** on the board. The technical proposal in the repository calls the feature **MH-21**; the two are matched by their titles. Actors: employees and the warden.

## Screens and flow

1. Staff open **Active hikes** from the staff navigation. The [list of hikes in progress](../exports/screens/FirstDesignPrototype/38-EscursioniAttive.svg) shows every hike whose departure has passed and that the hiker has not marked as completed ([MH-22](./17-mh22-confirm-safe-arrival.md)), ordered by expected return, the earliest first, so the late hikes are always at the top.
2. A summary row counts the active hikes, the people out (at least one per hike when the party size is not given), the late hikes and the missing ones.
3. Each card shows the hiker, the party size ([MH-23](./18-mh23-register-party-members.md)), the destination, the departure and the expected return, and a status: **In progress**, **Late · 50 min** once the expected return has passed, **Missing · 2 h 40 min** from 2 hours after it ([MH-24](./19-mh24-identify-overdue-hikers.md)).
4. Selecting a card opens the detail panel: the hiker's phone and email, the emergency contact, the destination, route and passage points, the times, and the party members with their phones. For a missing hike the panel says when the expected return was, when the wardens were alerted, and reminds staff to follow the hut's safety procedure.
5. **Refresh** reads the list again and shows the time of the last read.

## States and constraints

- The list is read-only: staff cannot complete, change or delete a hike. Only the hiker confirms the return ([MH-22](./17-mh22-confirm-safe-arrival.md)), so a late hike stays in the list until the hiker marks it.
- Hikes that have not started yet are not listed. With no hiker out, the page says so instead of showing an empty table.
- The party is optional: without a party size the card says **Party not given** and the count uses one person; with partial members the missing ones appear as "2 people without details".
- Late and missing are never color alone: the badge text gives the state and how late the hike is, and the cards have a colored edge as an extra cue.
- Times are in hut time (Europe/Rome). The states are computed with the server clock each time the list is read.
- A failed load shows an error with **Retry**; an expired session sends staff to the login page. On small screens the detail panel opens below the selected card.

The list comes from `GET /api/v1/staff/hikes/active`, defined in the [MH-21 API contract](../../../documentation/api.md#mh-21--view-active-hikes). In the application the page can live at `/staff/hikes`. The pop-up of [MH-24](./19-mh24-identify-overdue-hikers.md) links to this page.
