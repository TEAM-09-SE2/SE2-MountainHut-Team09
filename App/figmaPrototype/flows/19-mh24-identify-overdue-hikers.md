# 19 - MH-24 Identify overdue hikers

Design task: **MH-259**, under story **MH-244** on the board. The technical proposal in the repository calls the feature **MH-24**; the two are matched by their titles. Actors: employees and the warden (pop-up), the wardens (email).

## Screens and flow

1. A hike that is not completed ([MH-22](./17-mh22-confirm-safe-arrival.md)) **2 hours** after its expected return is **missing**. The backend creates an alert, then one more every hour, at 3, 4, 5 and 6 hours late: at most 5 alerts per hike.
2. While a staff member is logged in, the app checks for new alerts every minute, on every page. Each new alert opens a [pop-up](../exports/screens/FirstDesignPrototype/44-AvvisoDisperso.svg) over the current page: who is missing and how late, the hiker's phone and emergency contact, the party ([MH-23](./18-mh23-register-party-members.md)), the destination, route and passage points, and the departure and expected return.
3. **Open active hikes** leads to the [list of active hikes](./16-mh21-view-active-hikes.md), where the hike is at the top with the **Missing** badge. **Acknowledge** closes the pop-up.
4. Each alert is also [emailed to every warden](../exports/screens/FirstDesignPrototype/45-EmailDisperso.svg), with the same details and a link to the active hikes. The frame also shows the sequence of the alerts.

## States and constraints

- Each alert appears once per browser: the alerts already shown are remembered in the browser. A new hourly alert opens a new pop-up. When several alerts are new at once, the pop-up shows them one after the other ("1 of 2").
- Alerts stop as soon as the hiker confirms the return or cancels the hike; an alert for a hike completed in the meantime is not shown. After 6 hours no new alert is sent, but the hike stays missing in the list until it is completed.
- Each alert is created once, also if the server restarts. If the server was down, only the latest alert is sent, so wardens do not get a burst of old emails. Alerts can arrive up to one minute late.
- The pop-up does not depend on the email: if sending fails, staff still see the pop-up.
- The pop-up is an alert dialog: it takes focus on its title, it is announced by screen readers, and Esc acts as **Acknowledge**. The urgency is stated in text, not only by the red band. Hikers never see alerts.
- Times are in hut time (Europe/Rome). The alert helps staff decide; it does not replace the hut's safety procedure or the rescue services.

The pop-ups read `GET /api/v1/staff/hike-alerts`, and the alerts are created by the alert job, both defined in the [MH-24 API contract](../../../documentation/api.md#mh-24--identify-overdue-hikers). The email uses the same sender as the booking emails ([MH-03](./05-mh03-receive-confirmation.md)); in the application its subject is in English (`Missing hiker – <name>, <hours> h late`), like the other emails.
