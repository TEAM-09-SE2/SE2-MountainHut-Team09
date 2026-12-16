# Project documentation

Read the [implementation status](implementation-status.md) for the supported booking, employee, and password flows.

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
| MH-20 | [Register a hike](stories_detail/MH-20-register-a-hike.md) | Hikers register planned hikes, typed or from a predefined hike, and see their own hikes |
| MH-23 | [Register party members](stories_detail/MH-23-register-party-members.md) | Hikers give the optional party size and the known members with the hike, and change them from My hikes until the departure |

### Planned for sprint 4

These stories are designed in the API and database references, but not implemented yet. Their technical guides will be written together with the implementation.

| Story | Design | Availability on this branch |
| --- | --- | --- |
| MH-12 | [Monitor occupancy](api.md#mh-12--monitor-occupancy) | Not implemented |
| MH-21 | [View active hikes](api.md#mh-21--view-active-hikes) | Not implemented; uses the completion of MH-22 and the party of MH-23 |
| MH-22 | [Confirm safe arrival](api.md#mh-22--confirm-safe-arrival) | Not implemented; changes the overlap rule of MH-20 |
| MH-24 | [Identify overdue hikers](api.md#mh-24--identify-overdue-hikers) | Not implemented; depends on MH-21 and MH-22 |

The other stories from MH-12 onwards are product requirements, not implemented capabilities. Prototype frames and schema fields alone do not establish that an application flow is available.

## Keeping the guides aligned

Use routes, services, frontend pages, and `App/docker/postgres/schema.sql` to check behavior. Historical test results include the source revision and test conditions.
