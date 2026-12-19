# Implementation status

Mountain Hut implements MH-01 through MH-12 and MH-20 through MH-24. The integration of staff booking and password recovery in [PR #37](https://github.com/TEAM-09-SE2/SE2-MountainHut-Team09/pull/37) preserves employee management and booking cancellation.

| Area | Behavior |
| --- | --- |
| MH-01 to MH-06 | Hikers book and change their own reservations, and staff manage meal slots and view bookings. Availability and booking emails reflect the saved reservation. |
| MH-07 | Employees and wardens find hikers and book for existing accounts, new full accounts, or temporary guests. New account creation and seat allocation run in one transaction. |
| MH-08 | Hikers cancel their own bookings; staff cannot cancel. Cancellation releases seats and records who cancelled. |
| MH-09 | Employees and wardens copy all meal slots and table configurations of a source week into 1 to 12 future target weeks, replacing unreserved target slots and optionally copying slot menus. |
| MH-10 | Employees and wardens write, change, or remove the menu of each slot on the Menus page, and can start from a previous menu. Writes close at the start of the slot, and a change affects only that slot. |
| MH-11 | Any user, logged in or not, opens the Meals & menus page and sees the slots of a day with their times, free seats, booking status and menu. A slot without a menu says so. A bookable slot leads to the availability check with its day and time filled in. |
| MH-12 | Employees and wardens open Occupancy to see booked and free seats by slot and table, switch between the week and daily kitchen totals, and open the bookings filtered to a slot. Refresh reads a new snapshot of confirmed bookings. |
| MH-20 | Hikers register a planned hike with destination, route, optional passage points, departure and expected return, typed or started from a predefined hike, and see their own hikes. The departure must be in the future, and a hike cannot overlap another hike of the same hiker. |
| MH-21 | Employees and wardens open Active hikes to see every hike that has started and is not completed, earliest expected return first, with the hiker's name and phone, the party size, and an In progress, Late or Missing badge decided by the server clock. A summary counts the hikes, the people out, and the late and missing hikes. The page refreshes every minute, and Refresh reads the list at once. |
| MH-22 | Hikers mark their own hikes as completed from My hikes, at any time; a hike completed before its departure is cancelled. Completion is final and happens once. Each hike shows its status (planned, in progress, completed or cancelled), and a hike past its expected return reminds the hiker to mark it. A completed hike leaves the active hikes and counts for the overlap rule only until it was completed. |
| MH-23 | Hikers give the number of people in the party, themself included, and the first name, last name and optional phone of the other members they know, when registering a hike. Both are optional, and the members can be fewer than the party. Until the departure, the party of a planned hike can be replaced from My hikes; a completed or cancelled hike cannot be changed. |
| MH-24 | A job in the API server runs every minute. A hike not completed 2 hours after its expected return gets a missing alert, then one every hour up to 6 hours late; a missing hiker who completes the hike gets one return alert. Staff see each alert once per browser as a pop-up on any page, and the wardens receive it by email; a failed email is retried at the next run. |
| Employee accounts | Wardens list and create employee accounts. The API requires the warden role. |
| Mandatory password change | Login returns `mustChangePassword`. Employees and full hikers created by staff change their temporary password before using protected features. |
| Email password recovery | A single-use reset token expires after 24 hours. Confirmation replaces the password and consumes active tokens in one transaction. |

## Not implemented

MH-25 (giving the warden the emergency contact, notes and party members of an overdue hike for the rescue services) is not implemented, so MH-21 and MH-24 show only the hiker's name, phone and party size. The other MH-13 through MH-19 topics remain product requirements.

## Validation

See the [API reference](api.md) for request and response formats. The [latest validation](testing.md#latest-validation) records the automated suites and build of sprint 4 on `dev`, after MH-21 was merged. The earlier results for MH-11, MH-20 and MH-10, and the browser checks of the first stories, are kept in the same guide.
