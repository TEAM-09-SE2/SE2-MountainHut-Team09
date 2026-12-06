# 14 - MH-20 Register a hike

Design task: **MH-187**, under story **MH-167** on the board. The technical proposal in the repository calls the feature **MH-20**; the two are matched by their titles, which the team should confirm. Actor: a logged-in hiker.

## Screens and flow

1. The hiker logs in and opens [Register a hike](../exports/screens/FirstDesignPrototype/31-RegistraEscursione.svg). The **My hikes** entry in the navigation opens the list of registered hikes, from which a new registration starts.
2. The hiker enters the destination and the route description and adds passage points in the planned order, or chooses one of the [proposed hikes](../exports/screens/FirstDesignPrototype/33-PercorsiProposti.svg). Then they enter the planned departure and expected return, date and time, in hut time (Europe/Rome). The names in the screens are sample data: the real list is fixed and shipped with the application (issue 57). In the application the proposed hikes are in a panel next to the form (below it on mobile), not in a separate screen.
3. Choosing a proposed hike fills the form with an editable copy of the destination, description and passage points, and keeps the date and time already entered. It never registers the hike and never changes the proposed hike. If the form already has changes, the page asks before replacing them. The user can also return to the form without choosing.
4. **Register hike** saves the hike for the logged-in user. The [confirmation](../exports/screens/FirstDesignPrototype/35-EscursioneRegistrata.svg) with a summary of the saved data appears only after a successful response.
5. **Cancel** returns to the start without saving, asking for confirmation if the form was changed.

## States and constraints

- Destination, description, departure and return are required; passage points are optional. The destination has at most 200 characters and the description at most 1,000; there are at most 20 passage points of up to 100 characters each, none of them empty. Errors appear next to the fields and the data entered is kept.
- The list of proposed hikes can be empty or unreachable: the two states are shown differently, and the form can still be filled in by hand. A failed save keeps the form and offers a retry; duplicate submissions are prevented while saving. If the hike overlaps another registered hike, the page says so and keeps the data entered.
- Without a login, the user is sent to the login page and never led to believe that the hike was saved. Errors and labels are text and keyboard accessible; on mobile the panels stack in one column.
- Registering a hike helps staff understand the route, but it does not guarantee safety and does not replace rescue procedures. The expected return must follow the departure (issue 51). There is no deadline for registering, but the departure must be in the future, and a hike cannot overlap another hike of the same hiker (issue 62). Monitoring returns and sending notifications are not part of MH-20.

Fields, limits and rules are defined in the [MH-20 API contract](../../../documentation/api.md#mh-20--register-a-hike) and in the [story guide](../../../documentation/stories_detail/MH-20-register-a-hike.md). Screens 31, 33 and 35 predate issue 51 and do not show the departure and return dates and times.
