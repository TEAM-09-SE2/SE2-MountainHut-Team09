# MH-23 - Register party members

- **Business value:** 925
- **Requirement source:** MH-23 (shared course requirements)

## User story

As a hiker, I want to provide the number and details of the people in my party, so that the hut knows who is taking part in the hike.

## Purpose and scope

When registering a hike (MH-20), a logged-in hiker can say how many people are going and give the details of the other members they know. Until the departure, the hiker can change the party of a registered hike from My hikes.

Showing the party size to staff in the active hikes is MH-21, and in the alerts MH-24. Showing the party members to the warden is MH-25. MH-23 changes only the party: the destination, route, passage points and times of a registered hike still cannot be changed.

## Rules

The course clarifications on MH-23 set these rules:

- **No information is allowed:** as in MH-20, the hiker can register a hike without saying anything about the party.
- **Partial details:** the hiker may not know everybody, so the members listed can be fewer than the party.
- **Member details:** first name, last name and an optional phone number.
- **Changes until the start:** the party can be given and changed until the hike starts, that is until its planned departure (issue 53 of MH-20).

The application adds these rules:

- **Party size:** `partySize` counts the registering hiker too, so 1 means alone. It is a positive integer with no upper limit besides the database integer, because neither the story nor its clarifications give one.
- **Members:** at most `partySize - 1`, because the hiker is not listed. Members can be given only together with `partySize`, so staff always know how many people are out when they see some names.
- **Limits:** first and last name 1–100 characters after trimming, with no NUL character; the phone has digits only, at most 10, or is empty.
- **Members are not users:** they have no account, cannot log in and get no email.
- **Completed hikes:** a hike completed or cancelled with MH-22 cannot change its party, even before the departure.

## Actors and access control

- Hiker (logged in): gives and changes the party of their own hikes only. Another hiker's hike answers `404`, like a hike that does not exist.
- Staff (`employee` and `warden`): `403 FORBIDDEN_ROLE` on these APIs.
- Temporary hikers (MH-07) cannot log in, so they cannot register a hike or a party.

## API contract

| API | Access | Purpose |
| --- | --- | --- |
| `POST /api/v1/hikes` | hiker | Register a hike, with the optional `partySize` and `partyMembers` (MH-20 + MH-23) |
| `PUT /api/v1/hikes/:id/party` | hiker | Replace the party of one of the hiker's hikes before its departure |
| `GET /api/v1/me/hikes` | hiker | The hiker's hikes, each with `partySize` and `partyMembers` |
| `POST /api/v1/hikes/:id/complete` | hiker | Complete a hike (MH-22); the answer also has the party |

`PUT /api/v1/hikes/:id/party` replaces the whole party: a missing or `null` field is cleared, so the frontend always sends both. It answers `400 INVALID_INPUT` for invalid fields or unknown keys, `404 HIKE_NOT_FOUND`, `409 HIKE_ALREADY_COMPLETED` for a completed or cancelled hike, and `422 DEPARTURE_IN_PAST` once the hike has started. Full formats and errors are in the [API documentation](../api.md#mh-23--register-party-members).

## Data model and concurrency

`hike.party_size` holds the number of people (`NULL` when not given), and the `hike_party_member` table the known members; see [database.md](../database.md#110-hike_party_member). Members are a separate table, not an array like the passage points, because each member has several fields. The rule "at most `party_size - 1` members, and only with a size" spans several rows, so the backend checks it, not a constraint.

- **Registration:** the hike and its members are inserted in the same MH-20 transaction, after the hiker's advisory lock. If a member is not valid or the hike overlaps, nothing is saved.
- **Change:** one transaction locks the hike row with `SELECT ... FOR UPDATE`, refuses the change if `completed_at` is set or `departure_at <= now()`, then updates `party_size`, deletes the members and inserts the new ones. If the hiker completes the hike (MH-22) at the same moment, the two requests run one after the other, so a completed hike is never changed. Members get new ids at each change.
- **Times:** the departure check uses the database clock, like the rest of the hike rules.

## Frontend behavior

**Register a hike** (`/my-hikes/new`) has an optional **Your party** section under the itinerary.

- **Party size:** "How many people are going, you included?", with "One person less" and "One person more" buttons and "Don't say" to leave it empty.
- **Members:** "Add a member" adds first name, last name and an optional phone. The button says how many members can still be added and is disabled at the limit or without a party size. "Remove" deletes a member. Errors appear under the field once the hiker leaves it, and for all fields on "Register hike"; the focus then goes to the first wrong field.
- **Who is going:** a side panel summarizes the party as it will be saved: the hiker, the members with details, and the people without details.
- **Saved together:** a party left empty is not sent, so the hike is registered with no party information. Choosing a proposed hike keeps the party.
- **Confirmation:** the saved hike shows the party and reminds the hiker that it can be changed from My hikes until the departure.

**My hikes** (`/my-hikes`) shows the party on each card: "you" first, then the members with their phone, the people without details, or "Party size not given".

- **Edit party:** shown only on planned hikes, so not after the departure or on a completed or cancelled hike. The page re-renders at the next departure, so the button disappears when the hike starts.
- **Dialog:** the same editor in a modal dialog, filled with the saved party. "Save party" sends the whole party; the card is updated and says "Party updated.". Closing with unsaved changes asks "Discard your changes to the party?".
- **Refused change:** when the API answers that the hike has started, was completed or cancelled, or was not found, the dialog explains it, keeps only "Close" and the page reloads the list. A `401` sends the hiker to the login page, and a required password change to the password page.

The design prototype ([flow 18](../../App/figmaPrototype/flows/18-mh23-register-party-members.md)) came before the clarification that the party can be changed until the start: it limits the size to 50 and has no Edit party. The application has no upper limit on the size, like the API, and adds Edit party on My hikes.

## Implementation

- Routes/controller: `App/backend/src/routes/hike.routes.js`, `App/backend/src/controllers/hike.controller.js`
- Business logic and persistence: `App/backend/src/services/hike.service.js` (validation, errors), `App/backend/src/database/hike.repository.js` (insert with the hike, row lock and replacement, members read with the hikes)
- Schema: `hike.party_size` and `hike_party_member` in `App/docker/postgres/schema.sql`
- UI: `App/frontend/src/pages/RegisterHike.jsx`, `App/frontend/src/pages/MyHikes.jsx`; components in `App/frontend/src/components/hike/` (`PartyEditor.jsx`, `PartySummaryPanel.jsx`, `HikeParty.jsx`, `EditPartyDialog.jsx`); form state in `App/frontend/src/hooks/usePartyForm.js`
- Validation, payloads and error messages: `App/frontend/src/utils/partyFormat.js`, `App/frontend/src/utils/partyErrors.js`
- API calls: `App/frontend/src/services/hikeApi.js`
- API reference: [API documentation](../api.md#mh-23--register-party-members)

## Verification

- The backend end-to-end and integration tests cover access control, validation, registration with no party, a partial party or an invalid one, the replacement and removal of the party, another hiker's hike, cancelled hikes and started hikes. [End-to-end tests](../../App/backend/tests/e2e/hikeParty_test.js), [repository and service tests](../../App/backend/tests/integration/repository_and_service/hikeParty_test.js), [service and controller tests](../../App/backend/tests/integration/service_and_controller/hikeParty_test.js). The [hike end-to-end tests](../../App/backend/tests/e2e/hike_test.js) also check that completing a hike returns its party.
- The frontend integration tests cover the party on the registration form and the Edit party dialog on My hikes: the button hidden at the departure, a change refused because the hike has started, and the `401` and password change answers. [Register a hike tests](../../App/frontend/tests/integration/hikes/RegisterHike.test.jsx), [Edit party tests](../../App/frontend/tests/integration/hikes/EditParty.test.jsx)
- The test commands and results for the integrated story are recorded in the [testing guide](../testing.md#latest-validation).
