# 09 - MH-07 Reserve for a hiker

## Screens

- [Guest choice and quick entry](../exports/screens/FirstDesignPrototype/16-PrenotaPerOspite.svg)
- [Search for an existing guest](../exports/screens/FirstDesignPrototype/25-RicercaOspite.svg)
- [New account and email already in use](../exports/screens/FirstDesignPrototype/17-NuovoAccountOspite.svg)
- [Staff summary](../exports/screens/FirstDesignPrototype/18-RiepilogoStaff.svg)
- [Staff result](../exports/screens/FirstDesignPrototype/19-EsitoPrenotazioneStaff.svg)
- [Staff list](../exports/screens/FirstDesignPrototype/12-PrenotazioniStaff.svg)
- [Password recovery](../exports/screens/FirstDesignPrototype/20-RecuperoPassword.svg), [new password](../exports/screens/FirstDesignPrototype/21-NuovaPassword.svg), [confirmation](../exports/screens/FirstDesignPrototype/27-PasswordAggiornata.svg)

Staff start from quick entry for a temporary guest, or search for an existing guest, or create a full account. First and last name are required; a temporary guest has no email and cannot log in. A full account needs an email, and an email that is already in use suggests searching for the existing guest.

The flow continues with the date, slot, party, requirements and summary. Staff can book until the slot starts, as long as there are seats. Staff see who entered each booking and which guests are temporary. After confirmation, a temporary guest receives no email. For a new account, the temporary password is shown to staff only once, and staff must give it to the guest. It is not sent by email and must be changed at the first login.

Password recovery shows the same message for every valid request, so it does not reveal whether the account exists. The link can be used once and is valid for 24 hours; an expired or invalid link lets the user request a new one. A successful request does not guarantee that the email is delivered.

After the first login with the temporary password, the hiker must change it. See the [implementation status](../../../documentation/implementation-status.md).
