# 18 - MH-23 Register party members

Design task: **MH-260**, under story **MH-245** on the board. The technical proposal in the repository calls the feature **MH-23**; the two are matched by their titles. Actor: a logged-in hiker.

## Screens and flow

1. The hiker opens **Register a hike** ([MH-20](./14-mh20-register-hike.md)). Under the itinerary, the [form](../exports/screens/FirstDesignPrototype/42-GruppoEscursione.svg) has a new optional section, **Your party**.
2. **How many people are going, you included?** is a number from 1 to 50 (1 means alone), with **Don't say** to leave it empty.
3. Under **Members you know**, the hiker adds the other members whose details they know: first and last name are required, the phone is optional. The heading counts the members against the limit ("1 of 2 possible"), and **Add a member** says how many can still be added.
4. The side panel **Who is going** summarizes the party as it will be saved: the hiker, the members with details, and "1 person without details" for the rest.
5. **Register hike** saves the hike and its party together. The [confirmation](../exports/screens/FirstDesignPrototype/43-EscursioneConGruppo.svg) repeats the itinerary, the departure and expected return, and the party, and reminds the hiker to confirm the return ([MH-22](./17-mh22-confirm-safe-arrival.md)).

## States and constraints

- Both parts are optional, following the course clarifications: the hiker can give nothing about the party, only the number, or the number and only some of the members.
- The members can be at most the party size minus one. **Add a member** is disabled at the limit. If the hiker lowers the number below the members already entered, the error appears next to the field and the data entered is kept (alternative state in screen 42).
- Members can be added only after a party size is given, so staff always know how many people are out when they see some names. With **Don't say**, the members section is disabled.
- First and last name have at most 100 characters each; the phone follows the registration rule (at most 10 characters). Errors appear next to the field.
- The party is saved with the hike and cannot be changed later, like the rest of the hike. Members are not users: they get no account and no email.
- A failed save keeps the whole form. On small screens each member's fields stack, with **Remove** under them.

The fields `partySize` and `partyMembers` are added to `POST /api/v1/hikes`, as defined in the [MH-23 API contract](../../../documentation/api.md#mh-23--register-party-members). Staff see the party in the list of active hikes ([MH-21](./16-mh21-view-active-hikes.md)) and in the missing hiker alerts ([MH-24](./19-mh24-identify-overdue-hikers.md)). Screen 43 replaces [35 - Hike registration confirmation](../exports/screens/FirstDesignPrototype/35-EscursioneRegistrata.svg), which predates the departure and return times.
