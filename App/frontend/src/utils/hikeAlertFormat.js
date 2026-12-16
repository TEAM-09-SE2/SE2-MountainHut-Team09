import { HUT_TIME_ZONE, formatTime, toHutDate } from "./bookingFormat";

//The active hikes page of MH-21, where staff follow the missing hikers
export const ACTIVE_HIKES_PATH = "/staff/hikes";

//The last missing alert of a hike is sent 6 hours after its expected return (API: hoursLate 6)
export const LAST_ALERT_HOURS = 6;

export const isLastAlert = (alert) => alert.hoursLate >= LAST_ALERT_HOURS;

/**
 * How late a missing hiker is: "3 hours late". The last alert says "At least 6 hours late",
 * because the hike can be much later than that (never completed, or alerts missed while the
 * server was down): the expected return time is always shown next to it.
 */
export const lateHeading = (hoursLate) =>
  hoursLate >= LAST_ALERT_HOURS
    ? `At least ${LAST_ALERT_HOURS} hours late`
    : `${hoursLate} hours late`;

//"Tue 15 Dec", in hut time
export const formatShortDate = (isoString) =>
  new Date(isoString).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: HUT_TIME_ZONE,
  });

//"15:40" for today at the hut, "Tue 15 Dec, 15:40" for an earlier day: an alert can stay
//on the list for days (a hike never completed), and a return alert for 24 hours
export const formatAlertTime = (isoString, now = new Date()) =>
  toHutDate(isoString) === toHutDate(now)
    ? formatTime(isoString)
    : `${formatShortDate(isoString)}, ${formatTime(isoString)}`;

export const hikerName = (hike) => `${hike.hiker.firstName} ${hike.hiker.lastName}`;

//The missing alerts are the urgent ones: they are shown before the return alerts
const urgency = (alert) => (alert.kind === "missing" ? 0 : 1);
export const byUrgency = (a, b) => urgency(a) - urgency(b);
