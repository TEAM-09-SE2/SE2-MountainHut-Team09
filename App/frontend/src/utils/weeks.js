//Calendar weeks for MH-09 (repeat a weekly schedule).
//A week is identified by its Monday, as a YYYY-MM-DD string in hut local time, like the API.
//The dates are calendar days, so the arithmetic is done in UTC: no time zone or DST can shift a day.

const DAY_MS = 24 * 60 * 60 * 1000;

const toUtcDate = (date) => new Date(`${date}T00:00:00Z`);
const toDateString = (utcDate) => utcDate.toISOString().slice(0, 10);

export const MAX_COPY_WEEKS = 12;

//A real calendar day in YYYY-MM-DD with a plausible year (e.g. read from a link)
export const isValidDay = (value) => {
  if (!/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(value ?? "")) return false;
  const time = Date.parse(`${value}T12:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
};

export const addDays = (date, days) =>
  toDateString(new Date(toUtcDate(date).getTime() + days * DAY_MS));

//Monday of the week that contains the date (weeks go from Monday to Sunday)
export const mondayOf = (date) => {
  const weekday = toUtcDate(date).getUTCDay(); //0 = Sunday
  return addDays(date, -((weekday + 6) % 7));
};

//The 7 days of the week that starts on this Monday
export const weekDays = (monday) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

//Mondays of `count` consecutive weeks, starting from this Monday
export const consecutiveMondays = (monday, count) =>
  Array.from({ length: count }, (_, i) => addDays(monday, 7 * i));

//Number of days from one date to another (negative if `to` is before `from`)
export const daysBetween = (from, to) =>
  Math.round((toUtcDate(to).getTime() - toUtcDate(from).getTime()) / DAY_MS);

//Relative name of a week, e.g. "next week" or "in 3 weeks"
export function relativeWeekName(monday, thisMonday) {
  const weeks = daysBetween(thisMonday, monday) / 7;
  if (weeks === 0) return "this week";
  if (weeks === -1) return "last week";
  if (weeks === 1) return "next week";
  return weeks < 0 ? `${-weeks} weeks ago` : `in ${weeks} weeks`;
}

//Same rule as the API: the target weeks [target, target + weeks * 7) must not include the source week
export const targetIncludesSource = (sourceMonday, targetMonday, weeks) => {
  const offset = daysBetween(sourceMonday, targetMonday);
  return offset <= 0 && offset > -7 * weeks;
};

const dayMonth = (date) =>
  toUtcDate(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const year = (date) => date.slice(0, 4);
const day = (date) => String(Number(date.slice(8, 10)));

//"13 – 19 Jul 2026", "27 Jul – 2 Aug 2026", "28 Dec 2026 – 3 Jan 2027"
export const formatWeekRange = (monday) => {
  const sunday = addDays(monday, 6);
  if (year(monday) !== year(sunday)) {
    return `${dayMonth(monday)} ${year(monday)} – ${dayMonth(sunday)} ${year(sunday)}`;
  }
  if (monday.slice(5, 7) !== sunday.slice(5, 7)) {
    return `${dayMonth(monday)} – ${dayMonth(sunday)} ${year(sunday)}`;
  }
  return `${day(monday)} – ${dayMonth(sunday)} ${year(sunday)}`;
};

//"Mon 13 Jul"
export const formatShortDay = (date) =>
  toUtcDate(date).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

//Month a week belongs to: the month of its Thursday, so the one with most of its days (as in ISO weeks).
//"31 May – 6 Jun 2027" belongs to June 2027.
export const weekMonth = (monday) =>
  toUtcDate(addDays(monday, 3)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

//Consecutive weeks grouped by month, in order: [{ month: "June 2027", weeks: [monday, ...] }, ...]
export const groupWeeksByMonth = (mondays) => {
  const groups = [];
  for (const monday of mondays) {
    const month = weekMonth(monday);
    if (groups.at(-1)?.month !== month) groups.push({ month, weeks: [] });
    groups.at(-1).weeks.push(monday);
  }
  return groups;
};
