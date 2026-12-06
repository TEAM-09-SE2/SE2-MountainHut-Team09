# 08 - MH-06 Change a booking

## Screens

- [My bookings](../exports/screens/FirstDesignPrototype/13-LeMiePrenotazioni.svg)
- [Changes closed](../exports/screens/FirstDesignPrototype/26-ModificheChiuse.svg)
- [Prefilled form](../exports/screens/FirstDesignPrototype/14-ModificaPrenotazione.svg)
- [Change result and not enough seats](../exports/screens/FirstDesignPrototype/15-EsitoModifica.svg)

The list shows the date, time, party, requirements and status of each booking; past and cancelled bookings are dimmed. **Change** is shown only when the booking can still be changed: changes close 48 hours before the start of the current slot. Cancellation has a different deadline.

The form changes the slot, the party and the requirements with the same checks as a new booking. If there are not enough seats, the page shows the error and the original booking stays as it was. After saving, the page shows the updated summary and whether the email was actually sent; a failed email does not undo the change.
