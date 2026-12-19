# 17 - MH-22 Confirm safe arrival

Design task: **MH-258**, under story **MH-243** on the board. The technical proposal in the repository calls the feature **MH-22**; the two are matched by their titles. Actor: a logged-in hiker.

## Screens and flow

1. The hiker opens **My hikes**, the existing page of [MH-20](./14-mh20-register-hike.md). [Each hike](../exports/screens/FirstDesignPrototype/39-LeMieEscursioni.svg) now has a status: **Planned**, **In progress**, **Completed** or **Cancelled**, as returned by the API.
2. A hike in progress has the primary button **I'm back**. Once its expected return has passed, an amber notice says how late it is and that staff still see the hike as in progress.
3. A planned hike, not started yet, has the secondary button **Cancel hike**: following the course clarification, completing a hike before it starts cancels it.
4. Both buttons open a [confirmation dialog](../exports/screens/FirstDesignPrototype/40-ConfermaRientro.svg) with the destination, the times and the party. The dialog says the action is final. For a return it says staff will no longer see the hike and the wardens will not be alerted; for a cancellation, that the time becomes free for another hike. **Not yet** / **Keep hike** closes it without changes.
5. After a successful response, the [result](../exports/screens/FirstDesignPrototype/41-RientroConfermato.svg) shows a confirmation with the saved time, and the hike moves to **Completed** (or **Cancelled**) with no buttons.

## States and constraints

- A hike can be completed at any time: before it starts (cancelled), while in progress, or late. There is no time limit, and only the hiker who registered it can do it; staff cannot.
- The action is final and happens once: a completed or cancelled hike cannot be reopened or changed, and has no buttons.
- If the hike was already closed, for example from another tab (`409`), the page says so and reloads the list with the saved state. A network error keeps the hike in progress and offers **Retry**; success is never shown before the server confirms it. An expired session sends the hiker to the login page.
- While saving, the buttons are disabled to prevent a double submission. The dialog traps focus, starts on the safe button, and closes with Esc.
- Statuses are text, not only color; completed and cancelled hikes are greyed out but keep their text. Times are in hut time (Europe/Rome).
- The side panel explains why the confirmation matters: if the hiker does not confirm within 2 hours of the expected return, the wardens are alerted ([MH-24](./19-mh24-identify-overdue-hikers.md)).

The action calls `POST /api/v1/hikes/:id/complete`, and the status comes from the `status` and `completedAt` fields of `GET /api/v1/me/hikes`, defined in the [MH-22 API contract](../../../documentation/api.md#mh-22--confirm-safe-arrival). Once a hike is completed, it no longer appears to staff ([MH-21](./16-mh21-view-active-hikes.md)) and it counts for the MH-20 overlap rule only until it was completed.
