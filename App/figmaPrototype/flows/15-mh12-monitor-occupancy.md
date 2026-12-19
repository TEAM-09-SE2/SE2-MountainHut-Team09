# 15 - MH-12 Monitor occupancy

Design task: **MH-257**, under story **MH-12** on the board. Actors: employees and the warden.

## Screens and flow

1. Staff open **Occupancy** from the staff navigation. The page opens on the [current week](../exports/screens/FirstDesignPrototype/36-OccupazioneSettimana.svg): one column per day, one row per start time, and in each cell the booked seats over the total, the free seats and the number of bookings. When the week repeats the same slots ([MH-09](./11-mh09-repeat-weekly-schedule.md)), slots at the same time line up in the same row; a time with no slot on a day shows **No slot**.
2. Selecting a cell opens the detail of that slot under the grid: one tile per table with its seats, booked and free, and a link to the bookings of that slot ([MH-05](./07-mh05-party-requirements.md)), where staff read the names and the dietary requirements.
3. The **Day / Week** switch shows the [single day](../exports/screens/FirstDesignPrototype/37-OccupazioneGiorno.svg): one card per slot, with the same numbers, the bar of each table and the total of the day ("41 seats booked out of 56"), which is what the kitchen prepares for.
4. The arrows move by one day or one week; **Today** returns to the current period. **Refresh** reads the numbers again and shows the time of the last read.

## States and constraints

- The page only reads: it never changes slots, tables or bookings. Only `confirmed` bookings count, staff bookings ([MH-07](./09-mh07-reserve-for-hiker.md)) count like web bookings, and the seats of a cancelled booking ([MH-08](./10-mh08-cancel-booking.md)) are free again.
- Past slots stay visible in grey with **Concluded**, so staff can compare demand with previous meals; their numbers are computed from the bookings as they are now.
- Status is never color alone: each cell and card has a text label (**Available**, **Almost full** from 80%, **Full**, **Concluded**) next to the bar. Full slots also have an amber background.
- A slot belongs to the day on which it starts, in hut time (Europe/Rome). One request covers at most 31 days, so a week or a day is always a single request.
- A day without slots shows a clear message and a link to the schedule; a failed load shows an error with **Retry** and never shows the old numbers as current. While loading, the previous numbers are dimmed.
- The numbers are a snapshot: a booking made right after the read appears at the next refresh. There is no automatic polling.
- On small screens the week grid becomes a list of days, each with its slots; the day view stacks the slot cards. Tab order follows the visual order and the selected cell is announced.

The early frames [03 - Daily service](../exports/screens/FirstDesignPrototype/03-ServiziDelGiorno.jpg) and [04 - Weekly planning](../exports/screens/FirstDesignPrototype/04-PianificazioneSettimanale.jpg) already showed occupancy cards; screens 36 and 37 replace them for MH-12 and leave out what is not part of the story (closing a slot, waiting lists). The data comes from `GET /api/v1/staff/occupancy?from=&to=`, defined in the [MH-12 API contract](../../../documentation/api.md#mh-12--monitor-occupancy). In the application the page can live at `/staff/occupancy`.
