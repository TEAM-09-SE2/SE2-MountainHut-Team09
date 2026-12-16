//Helpers of the occupancy page, without React: the period of a day or a week and its name,
//the status of a slot (available, almost full, full, concluded), the rows of the week grid,
//the labels of seats and bookings and the link to the bookings of a slot.
import { formatLongDate, formatTime, toHutDate } from "./bookingFormat";
import { addDays, formatShortDay, formatWeekRange, mondayOf, weekDays } from "./weeks";

export { isValidDay } from "./weeks";

export const VIEWS = { DAY: "day", WEEK: "week" };

//From this share of booked seats a slot is "Almost full"
export const ALMOST_FULL_RATIO = 0.8;

export const STATUS = {
  AVAILABLE: "available",
  ALMOST_FULL: "almostFull",
  FULL: "full",
  CONCLUDED: "concluded",
};

export const STATUS_LABELS = {
  [STATUS.AVAILABLE]: "Available",
  [STATUS.ALMOST_FULL]: "Almost full",
  [STATUS.FULL]: "Full",
  [STATUS.CONCLUDED]: "Concluded",
};

export const parseView = (value) => (value === VIEWS.DAY ? VIEWS.DAY : VIEWS.WEEK);

//The days requested for a view: one day, or Monday to Sunday of the week of `date`
export const periodOf = (view, date) => {
  if (view === VIEWS.DAY) return { from: date, to: date };
  const monday = mondayOf(date);
  return { from: monday, to: addDays(monday, 6) };
};

//The arrows move by one day or by one week
export const shiftDate = (view, date, steps) => addDays(date, steps * (view === VIEWS.DAY ? 1 : 7));

//Noon UTC is the same calendar day at the hut, in winter and in summer
export const formatDay = (date) => formatLongDate(`${date}T12:00:00Z`);

export const periodLabel = (view, date) =>
  view === VIEWS.DAY ? formatDay(date) : formatWeekRange(mondayOf(date));

export const ratio = (booked, total) => (total > 0 ? Math.min(booked / total, 1) : 0);

//Status is computed at the time of the read, so it matches the numbers on screen
export const slotStatus = (slot, now) => {
  if (Date.parse(slot.endAt) <= now) return STATUS.CONCLUDED;
  if (slot.freeSeats <= 0) return STATUS.FULL;
  if (ratio(slot.bookedSeats, slot.totalSeats) >= ALMOST_FULL_RATIO) return STATUS.ALMOST_FULL;
  return STATUS.AVAILABLE;
};

export const slotDay = (slot) => toHutDate(slot.startAt);

export const seatsLabel = (count) => `${count} ${count === 1 ? "seat" : "seats"}`;
export const bookingsLabel = (count) => `${count} ${count === 1 ? "booking" : "bookings"}`;
export const freeLabel = (count) => `${count} free`;

//Week grid: one column per day, one row per start time in hut time. Slots that start at the same
//time on different days share a row; several slots of the same day and time share a cell.
//Returns { days, rows: [{ time, endTimes, cells: { [day]: [slot, ...] } }] }, rows ordered by time.
export const buildWeekGrid = (slots, monday) => {
  const days = weekDays(monday);
  const rowsByTime = new Map();
  for (const slot of slots) {
    const day = slotDay(slot);
    if (!days.includes(day)) continue;
    const time = formatTime(slot.startAt);
    const row = rowsByTime.get(time) ?? { time, endTimes: new Set(), cells: {} };
    row.endTimes.add(formatTime(slot.endAt));
    (row.cells[day] ??= []).push(slot);
    rowsByTime.set(time, row);
  }
  const rows = [...rowsByTime.values()]
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((row) => ({ ...row, endTimes: [...row.endTimes] }));
  return { days, rows };
};

//Slots grouped by their hut day, for the list of days on small screens: [{ day, slots }]
export const groupByDay = (slots, days) =>
  days.map((day) => ({ day, slots: slots.filter((slot) => slotDay(slot) === day) }));

//"Wed 15 Jul · 19:00 – 20:15", to name a slot outside its column
export const slotName = (slot) =>
  `${formatShortDay(slotDay(slot))} · ${formatTime(slot.startAt)} – ${formatTime(slot.endAt)}`;

//Where staff read the names and the dietary requirements of the bookings
export const bookingsLink = (day, slotId) => {
  const query = new URLSearchParams({ date: day });
  if (slotId !== undefined) query.set("slot", String(slotId));
  return `/staff/bookings?${query}`;
};
