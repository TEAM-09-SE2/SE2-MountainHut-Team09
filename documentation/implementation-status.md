# Implementation status

Mountain Hut implements MH-01 through MH-11, MH-20 and MH-23. The integration of staff booking and password recovery in [PR #37](https://github.com/TEAM-09-SE2/SE2-MountainHut-Team09/pull/37) preserves employee management and booking cancellation.

| Area | Behavior |
| --- | --- |
| MH-01 to MH-06 | Hikers book and change their own reservations, and staff manage meal slots and view bookings. Availability and booking emails reflect the saved reservation. |
| MH-07 | Employees and wardens find hikers and book for existing accounts, new full accounts, or temporary guests. New account creation and seat allocation run in one transaction. |
| MH-08 | Hikers cancel their own bookings; staff cannot cancel. Cancellation releases seats and records who cancelled. |
| MH-09 | Employees and wardens copy all meal slots and table configurations of a source week into 1 to 12 future target weeks, replacing unreserved target slots and optionally copying slot menus. |
| MH-10 | Employees and wardens write, change, or remove the menu of each slot on the Menus page, and can start from a previous menu. Writes close at the start of the slot, and a change affects only that slot. |
| MH-11 | Any user, logged in or not, opens the Meals & menus page and sees the slots of a day with their times, free seats, booking status and menu. A slot without a menu says so. A bookable slot leads to the availability check with its day and time filled in. |
| MH-20 | Hikers register a planned hike with destination, route, optional passage points, departure and expected return, typed or started from a predefined hike, and see their own hikes. The departure must be in the future, and a hike cannot overlap another hike of the same hiker. |
| MH-23 | Hikers give the number of people in the party, themself included, and the first name, last name and optional phone of the other members they know, when registering a hike. Both are optional, and the members can be fewer than the party. Until the departure, the party of a planned hike can be replaced from My hikes; a completed or cancelled hike cannot be changed. |
| Employee accounts | Wardens list and create employee accounts. The API requires the warden role. |
| Mandatory password change | Login returns `mustChangePassword`. Employees and full hikers created by staff change their temporary password before using protected features. |
| Email password recovery | A single-use reset token expires after 24 hours. Confirmation replaces the password and consumes active tokens in one transaction. |

## Planned for sprint 4

MH-12 (monitor occupancy), MH-21 (view active hikes), MH-22 (confirm safe arrival) and MH-24 (identify overdue hikers) are designed in the [API reference](api.md) and the [database reference](database.md), but not implemented yet. `schema.sql` already has the 11 tables of the database reference, with the `hike.completed_at` and `hike.party_size` columns and the `hike_party_member` and `hike_alert` tables, but the backend runs no alert job yet.

## Validation

See the [API reference](api.md) for request and response formats. The [latest validation](testing.md#latest-validation) records the automated suites, build, static analysis and browser check for MH-11 on `dev`, the automated suites and build for `mh10/feat/main`, and the automated suites, build and browser check for `mh20/feat/main`. The browser results for the earlier stories are under [previous dev validation](testing.md#previous-dev-validation).
