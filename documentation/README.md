# Project documentation

Read the [implementation status](implementation-status.md) for the supported booking, hike, employee, and password flows.

## Start here

| Task | Guide |
| --- | --- |
| Understand the project and start it locally | [Repository README](../README.md) |
| Run the release Docker image | [Run the release with Docker](../README.md#run-the-release-with-docker) |
| Build, test and publish the release image, or make the secrets zip | [Docker release guide](docker-release.md) |
| Find application components and commands | [Application guide](../App/README.md) |
| Run or inspect the API server | [Backend guide](../App/backend/README.md) |
| Run or inspect the browser client | [Frontend guide](../App/frontend/README.md) |
| Check implemented features | [Implementation status](implementation-status.md) |
| Run tests, reproduce browser scenarios, and read the latest results | [Testing guide](testing.md) |
| Use the HTTP API | [API reference](api.md) |
| Understand tables, constraints, and transactions | [Database reference](database.md) |
| Understand component relationships | [Architecture](architecture-diagram.md) |
| Understand the domain and terminology | [Project context](../context.md) |
| Inspect design flows and static screen exports, including the sprint 4 designs for MH-12 and MH-21 to MH-24 | [Design prototype](../App/figmaPrototype/README.md) |
## Story guides

| Story | Technical guide | Availability on this branch |
| --- | --- | --- |
| MH-01 | [Book a table](stories_detail/MH-01-book-a-table.md) | Implemented |
| MH-02 | [Define slot capacity](stories_detail/MH-02-define-slot-capacity.md) | Implemented |
| MH-03 | [Receive confirmation](stories_detail/MH-03-receive-confirmation.md) | Implemented for web and staff bookings with an email |
| MH-04 | [Check availability](stories_detail/MH-04-check-availability.md) | Implemented; does not reserve seats |
| MH-05 | [Party requirements](stories_detail/MH-05-party-requirements.md) | Implemented in bookings, emails, and staff lists |
| MH-06 | [Change a booking](stories_detail/MH-06-change-a-booking.md) | Implemented for the booking owner |
| MH-07 | [Reserve for a hiker](stories_detail/MH-07-reserve-for-a-hiker.md) | Staff booking, temporary passwords for full accounts, and email password recovery |
| MH-08 | [Cancel a booking](stories_detail/MH-08-cancel-a-booking.md) | Hiker cancellation with seat release and email outcomes |
| MH-09 | [Repeat a weekly schedule](stories_detail/MH-09-repeat-a-weekly-schedule.md) | Staff copy-week flow and API to repeat a week's meal slots across 1 to 12 future weeks, optionally copying menus |
| MH-10 | [Define menus](stories_detail/MH-10-define-menus.md) | Staff menus page and API for writing, reusing, and removing slot menus until the slot starts |
| MH-11 | [View meal details](stories_detail/MH-11-view-meal-details.md) | Public meals page with the slots of a day, their seats and their menus; `menu` in the public slot list |
| MH-12 | [Monitor occupancy](stories_detail/MH-12-monitor-occupancy.md) | Staff occupancy page with week and day views, totals by slot and table, and a daily kitchen total |
| MH-20 | [Register a hike](stories_detail/MH-20-register-a-hike.md) | Hikers register planned hikes, typed or from a predefined hike, and see their own hikes |
| MH-21 | [View active hikes](stories_detail/MH-21-view-active-hikes.md) | Staff active hikes page with in progress, late and missing hikes, refreshed every minute and on demand |
| MH-22 | [Confirm safe arrival](stories_detail/MH-22-confirm-safe-arrival.md) | Hikers mark their hikes as completed, or cancel them before the departure, from My hikes; hikes show their status |
| MH-23 | [Register party members](stories_detail/MH-23-register-party-members.md) | Hikers give the optional party size and the known members with the hike, and change them from My hikes until the departure |
| MH-24 | [Identify overdue hikers](stories_detail/MH-24-identify-overdue-hikers.md) | Missing-hiker alerts from 2 to 6 hours late and a return alert, as staff pop-ups and emails to the wardens, created by a job that runs every minute |

The hike stories build on each other: MH-22 adds the status and completion time that MH-21 and MH-24 use, MH-23 adds the party size that MH-21 and MH-24 show, and the MH-24 pop-up links to the MH-21 page. Giving the warden the emergency contact, notes and party members of an overdue hike is MH-25, which is not implemented.

## Keeping the guides aligned

Use routes, services, frontend pages, and `App/docker/postgres/schema.sql` to check behavior. Historical test results include the source revision and test conditions.
