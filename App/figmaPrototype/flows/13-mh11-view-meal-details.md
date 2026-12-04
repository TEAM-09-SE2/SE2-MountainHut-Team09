# 13 - MH-11 View meal times and menus

Design task: **MH-185**. Actors: visitors, including those who are not logged in, and logged-in hikers.

## Screen and flow

The [meals view](../exports/screens/FirstDesignPrototype/30-DettagliPasti.svg) starts from the hut and lets the user choose a date. Each slot shows its time, its availability and its menu; a missing menu is stated clearly. Formatted content follows [MH-10](./12-mh10-define-menus.md) and HTML is never interpreted.

**Check availability** leads to the [availability check](./06-mh04-check-availability.md), where the user enters the date, the time and the party size. Reading the meal details does not reserve seats. Booking requires a login, as in the existing flow, and seats are checked again before confirmation.

## States

- No slots on the date: a clear message and a way to change the date.
- No menu defined: **Menu not available yet**; the menu of another slot is never reused implicitly.
- Full or closed slot: the status is shown without suggesting that seats can be reserved. Waiting lists, which are not available, are never promised.
- Loading and network errors: the status is shown with a way to try again, and an error is never replaced by an empty list.
- On mobile, the date selection and the slots come first and the information panel after them; information never depends on color alone.

The availability and content in the screen are design examples. The flow is implemented on the `/meals` page, which reads the menus from the `menu` field of the public `GET /api/v1/slots?date=` API. Its rules are in the [MH-11 story guide](../../../documentation/stories_detail/MH-11-view-meal-details.md).
