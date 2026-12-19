# Design Prototype (Figma-style)

This folder contains design flow documents and static screen exports. The flow documents are in English; the exported screen frames are in Italian, so their file names and labels are Italian. These artifacts describe intended interactions, not proof that every flow is implemented. See the [implementation status](../../documentation/implementation-status.md) and [frontend guide](../frontend/README.md) for the current branch behavior.

## Core screens

- [00 - Home](./flows/00-home.md)
- [01 - Login](./flows/01-login.md)
- [02 - Registration](./flows/02-registration.md)

## Booking and slot lifecycle flows available in this repository

- [03 - MH-01 Book a table](./flows/03-mh01-book-a-table.md)
- [04 - MH-02 Define slot capacity](./flows/04-mh02-define-slot-capacity.md)
- [05 - MH-03 Receive confirmation](./flows/05-mh03-receive-confirmation.md)
- [06 - MH-04 Check availability](./flows/06-mh04-check-availability.md)
- [07 - MH-05 Party requirements](./flows/07-mh05-party-requirements.md)
- [08 - MH-06 Change booking](./flows/08-mh06-change-booking.md)
- [MH-06 technical interaction notes](./flows/07-mh06-change-booking.md)
- [09 - MH-07 Reserve for hiker](./flows/09-mh07-reserve-for-hiker.md)
- [MH-07 technical interaction notes](./flows/08-mh07-reserve-for-a-hiker.md)
- [MH-07 Password recovery](./flows/09-mh07-password-recovery.md)
- [10 - MH-08 Cancel booking](./flows/10-mh08-cancel-booking.md)

## Sprint 3 flows

- [11 - MH-09 Repeat a weekly schedule (MH-180)](./flows/11-mh09-repeat-weekly-schedule.md)
- [12 - MH-10 Define menus (MH-182)](./flows/12-mh10-define-menus.md)
- [13 - MH-11 View meal details (MH-185)](./flows/13-mh11-view-meal-details.md)
- [14 - MH-20 Register a hike (board MH-167 / task MH-187)](./flows/14-mh20-register-hike.md)

These are static designs, not an interactive Figma prototype. All four sprint 3 flows are implemented; their behavior is described in the story guides for [MH-09](../../documentation/stories_detail/MH-09-repeat-a-weekly-schedule.md), [MH-10](../../documentation/stories_detail/MH-10-define-menus.md), [MH-11](../../documentation/stories_detail/MH-11-view-meal-details.md) and [MH-20](../../documentation/stories_detail/MH-20-register-a-hike.md). Screens 31, 33 and 35 of MH-20 predate the departure and return times; screens 42 and 43 of MH-23 show them.

## Sprint 4 flows

| Flow | Repository story | Board story | Design task | Actor |
| --- | --- | --- | --- | --- |
| [15 - Monitor occupancy](./flows/15-mh12-monitor-occupancy.md) | MH-12 | MH-12 | MH-257 | Staff |
| [16 - View active hikes](./flows/16-mh21-view-active-hikes.md) | MH-21 | MH-242 | MH-256 | Staff |
| [17 - Confirm safe arrival](./flows/17-mh22-confirm-safe-arrival.md) | MH-22 | MH-243 | MH-258 | Hiker |
| [18 - Register party members](./flows/18-mh23-register-party-members.md) | MH-23 | MH-245 | MH-260 | Hiker |
| [19 - Identify overdue hikers](./flows/19-mh24-identify-overdue-hikers.md) | MH-24 | MH-244 | MH-259 | Staff and wardens |

These are static designs, not an interactive Figma prototype. All five sprint 4 flows are implemented; their behavior is described in the story guides for [MH-12](../../documentation/stories_detail/MH-12-monitor-occupancy.md), [MH-21](../../documentation/stories_detail/MH-21-view-active-hikes.md), [MH-22](../../documentation/stories_detail/MH-22-confirm-safe-arrival.md), [MH-23](../../documentation/stories_detail/MH-23-register-party-members.md) and [MH-24](../../documentation/stories_detail/MH-24-identify-overdue-hikers.md), and their API and data in the [API reference](../../documentation/api.md) and the [database reference](../../documentation/database.md). The board and repository identifiers are matched by the story titles.

The application differs from the designs where the stories or their clarifications changed after the design:

- **MH-21:** the design has a detail panel with the hiker's email, emergency contact and party members. The application leaves those details to MH-25, which is not implemented, and shows the route and passage points inside each card.
- **MH-22:** the design names the button **I'm back** and shows the result on a separate screen. The application uses **Mark as completed**, matching the API and the overdue reminder, and shows the result on the hike card.
- **MH-23:** the design limits the party to 50 people and has no way to change it. The application has no upper limit and adds **Edit party** on My hikes until the departure.

The hike stories depend on each other: MH-22 adds the hike status that MH-21 and MH-24 use, MH-23 extends the MH-20 form and adds the party to MH-21 and MH-24, and MH-24 links its alerts to the MH-21 page. The staff navigation gains two entries, **Occupancy** and **Active hikes**: with up to eight links, the navbar shows the staff links from 1280 px and uses the menu button on smaller screens. The other MH-13 through MH-19 topics remain product requirements.

MH-07 uses single-use recovery links valid for **24 hours**. Staff see a new full account's temporary password once. The hiker changes it at first login. MH-08 frames show booking cancellation.

Use the [application guide](../README.md) to run the implementation and the [test results](../../documentation/testing.md#latest-validation) to see which flows were verified in the browser.

## HCI baseline (strict, applied to every screen)

1. Visibility of status
2. Error prevention
3. Recognition over recall
4. Consistency and standards
5. User control and safe undo/confirm paths
6. Accessible contrast and keyboard order
7. Progressive disclosure
8. Explicit feedback after every critical action

## Visual screen exports

- [00 - Homepage](./exports/screens/FirstDesignPrototype/00-HomePage.jpg)
- [01 - Logged-in user](./exports/screens/FirstDesignPrototype/01-PaginaUtenteLoggato.jpg)
- [02 - Bookings](./exports/screens/FirstDesignPrototype/02-PaginaPrenotazioni.jpg)
- [03 - Daily services](./exports/screens/FirstDesignPrototype/03-ServiziDelGiorno.jpg)
- [04 - Weekly planning](./exports/screens/FirstDesignPrototype/04-PianificazioneSettimanale.jpg)
- [05 - Login](./exports/screens/FirstDesignPrototype/05-Login.jpg)
- [06 - Registration](./exports/screens/FirstDesignPrototype/06-Registrazione.jpg)
- [07 - Define slot capacity](./exports/screens/FirstDesignPrototype/07-DefinizioneCapacita.svg)
- [08 - Booking confirmation](./exports/screens/FirstDesignPrototype/08-ConfermaPrenotazione.svg)
- [09 - Check availability](./exports/screens/FirstDesignPrototype/09-VerificaDisponibilita.svg)

### New screens: requirements, changes, staff reservations and cancellation

The following are static SVG design frames, suitable for import into Figma. They are not an interactive Figma prototype. Panels labelled **stato alternativo** show a separate UI state, not simultaneous live feedback. The flows above explain the transitions.

- [10 - Party requirements](./exports/screens/FirstDesignPrototype/10-EsigenzeGruppo.svg)
- [11 - Booking review](./exports/screens/FirstDesignPrototype/11-RiepilogoEsigenze.svg)
- [12 - Staff bookings](./exports/screens/FirstDesignPrototype/12-PrenotazioniStaff.svg)
- [13 - My bookings](./exports/screens/FirstDesignPrototype/13-LeMiePrenotazioni.svg)
- [14 - Change booking](./exports/screens/FirstDesignPrototype/14-ModificaPrenotazione.svg)
- [15 - Change result](./exports/screens/FirstDesignPrototype/15-EsitoModifica.svg)
- [16 - Reserve for a hiker](./exports/screens/FirstDesignPrototype/16-PrenotaPerOspite.svg)
- [17 - New hiker account](./exports/screens/FirstDesignPrototype/17-NuovoAccountOspite.svg)
- [18 - Staff booking review](./exports/screens/FirstDesignPrototype/18-RiepilogoStaff.svg)
- [19 - Staff booking result](./exports/screens/FirstDesignPrototype/19-EsitoPrenotazioneStaff.svg)
- [20 - Password recovery](./exports/screens/FirstDesignPrototype/20-RecuperoPassword.svg)
- [21 - Set new password](./exports/screens/FirstDesignPrototype/21-NuovaPassword.svg)
- [22 - Confirm cancellation](./exports/screens/FirstDesignPrototype/22-ConfermaAnnullamento.svg)
- [23 - Cancellation result](./exports/screens/FirstDesignPrototype/23-EsitoAnnullamento.svg)
- [24 - Booking confirmation with requirements](./exports/screens/FirstDesignPrototype/24-ConfermaConEsigenze.svg)
- [25 - Search hikers](./exports/screens/FirstDesignPrototype/25-RicercaOspite.svg)
- [26 - Changes closed](./exports/screens/FirstDesignPrototype/26-ModificheChiuse.svg)
- [27 - Password updated](./exports/screens/FirstDesignPrototype/27-PasswordAggiornata.svg)

### Sprint 3 screens

- [28 - Repeat a week](./exports/screens/FirstDesignPrototype/28-RipetiSettimana.svg)
- [29 - Define a slot menu](./exports/screens/FirstDesignPrototype/29-DefinisciMenu.svg)
- [30 - Meal times and menus](./exports/screens/FirstDesignPrototype/30-DettagliPasti.svg)
- [31 - Register a hike](./exports/screens/FirstDesignPrototype/31-RegistraEscursione.svg)
- [32 - Confirm the week copy](./exports/screens/FirstDesignPrototype/32-ConfermaRipetizione.svg)
- [33 - Choose a predefined hike](./exports/screens/FirstDesignPrototype/33-PercorsiProposti.svg)
- [34 - Reuse a previous menu](./exports/screens/FirstDesignPrototype/34-MenuPrecedenti.svg)
- [35 - Hike registration confirmation](./exports/screens/FirstDesignPrototype/35-EscursioneRegistrata.svg)

### Sprint 4 screens

The sample data is set on Wednesday 15 July 2026, with the same test users as the application (Anna Neri, Paolo Gallo, Sara Conti, Tom Smith). The dashed boxes labelled **stato alternativo** show separate states, not simultaneous feedback.

- [36 - Occupancy, week view](./exports/screens/FirstDesignPrototype/36-OccupazioneSettimana.svg) (MH-12)
- [37 - Occupancy, day view](./exports/screens/FirstDesignPrototype/37-OccupazioneGiorno.svg) (MH-12)
- [38 - Active hikes for staff](./exports/screens/FirstDesignPrototype/38-EscursioniAttive.svg) (MH-21)
- [39 - My hikes with statuses and actions](./exports/screens/FirstDesignPrototype/39-LeMieEscursioni.svg) (MH-22)
- [40 - Confirm the return or cancel the hike](./exports/screens/FirstDesignPrototype/40-ConfermaRientro.svg) (MH-22)
- [41 - Return confirmed](./exports/screens/FirstDesignPrototype/41-RientroConfermato.svg) (MH-22)
- [42 - Register a hike with the party](./exports/screens/FirstDesignPrototype/42-GruppoEscursione.svg) (MH-23)
- [43 - Hike registered with the party](./exports/screens/FirstDesignPrototype/43-EscursioneConGruppo.svg) (MH-23)
- [44 - Missing hiker pop-up](./exports/screens/FirstDesignPrototype/44-AvvisoDisperso.svg) (MH-24)
- [45 - Missing hiker email to the wardens](./exports/screens/FirstDesignPrototype/45-EmailDisperso.svg) (MH-24)

These SVGs are individual importable frames. Screen transitions and alternate/error states are described in the linked flows; they are not interactive until connected in Figma.

The repository's story identifiers MH-05–MH-08 correspond to the four requested topics; the issue-board identifiers in the supplied screenshots differ.
