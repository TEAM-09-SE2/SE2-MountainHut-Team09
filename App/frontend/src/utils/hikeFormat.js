import { HUT_TIME_ZONE, formatLongDate, formatTime } from "./bookingFormat";

//Same limits as the API
export const MAX_DESTINATION_LENGTH = 200;
export const MAX_ROUTE_LENGTH = 1000;
export const MAX_PASSAGE_POINTS = 20;
export const MAX_PASSAGE_POINT_LENGTH = 100;

export const EMPTY_HIKE_FORM = {
  destination: "",
  route: "",
  passagePoints: [],
  departureAt: "",
  expectedReturnAt: "",
};

//The API counts characters, not UTF-16 units, after trimming
export const charCount = (value) => [...String(value ?? "").trim()].length;

const DATE_TIME_INPUT_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

const hutPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: HUT_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

//Minutes between hut time and UTC at the given instant (+60 in winter, +120 in summer)
const hutOffsetMinutes = (date) => {
  const parts = Object.fromEntries(
    hutPartsFormatter.formatToParts(date).map(({ type, value }) => [type, Number(value)]),
  );
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  const instant = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((asUtc - instant) / 60000);
};

const formatOffset = (minutes) => {
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  const hours = String(Math.floor(abs / 60)).padStart(2, "0");
  const mins = String(abs % 60).padStart(2, "0");
  return `${sign}${hours}:${mins}`;
};

/**
 * The value of a datetime-local input ("2026-11-01T07:00") read as hut time (Europe/Rome),
 * as ISO 8601 with its offset ("2026-11-01T07:00:00+01:00"). Null if the value is not valid.
 */
export const hutDateTimeToIso = (value) => {
  const match = DATE_TIME_INPUT_REGEX.exec(String(value ?? ""));
  if (!match) return null;

  const [, year, month, day, hour, minute, second = "00"] = match;
  const wallUtc = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second);
  const check = new Date(wallUtc);
  if (
    check.getUTCFullYear() !== +year ||
    check.getUTCMonth() !== +month - 1 ||
    check.getUTCDate() !== +day ||
    +hour > 23 ||
    +minute > 59 ||
    +second > 59
  ) {
    return null;
  }

  //The offset depends on the instant itself: a second pass gets it right around DST changes
  let offset = hutOffsetMinutes(new Date(wallUtc));
  offset = hutOffsetMinutes(new Date(wallUtc - offset * 60000));

  return `${year}-${month}-${day}T${hour}:${minute}:${second}${formatOffset(offset)}`;
};

//An API date (UTC) as the value of a datetime-local input, in hut time
export const isoToHutDateTimeInput = (isoString) => {
  const parts = Object.fromEntries(
    hutPartsFormatter.formatToParts(new Date(isoString)).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
};

//"Sunday 1 November 2026, 07:00", in hut time
export const formatHikeDateTime = (isoString) =>
  `${formatLongDate(isoString)}, ${formatTime(isoString)}`;

//"Sun 1 Nov, 07:00", in hut time, where there is little space
export const formatShortHikeDateTime = (isoString) => {
  const date = new Date(isoString).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: HUT_TIME_ZONE,
  });
  return `${date}, ${formatTime(isoString)}`;
};

const validateText = (value, label, maxLength) => {
  const count = charCount(value);
  if (count === 0) return `${label} is required.`;
  if (count > maxLength) return `${label} can have at most ${maxLength} characters.`;
  if (String(value).includes("\u0000")) return `${label} contains characters that are not allowed.`;
  return null;
};

/**
 * Same rules as POST /api/v1/hikes. Returns the errors by field (only the fields with an error);
 * `passagePoints` is a list with one message (or null) per point.
 * @param {typeof EMPTY_HIKE_FORM} values
 * @param {Date} [now]
 */
export const validateHikeForm = (values, now = new Date()) => {
  const errors = {};

  const destination = validateText(values.destination, "Destination", MAX_DESTINATION_LENGTH);
  if (destination) errors.destination = destination;

  const route = validateText(values.route, "Route description", MAX_ROUTE_LENGTH);
  if (route) errors.route = route;

  const pointErrors = values.passagePoints.map((point) => {
    if (charCount(point) === 0) return "Enter the passage point or remove it.";
    return validateText(point, "A passage point", MAX_PASSAGE_POINT_LENGTH);
  });
  if (pointErrors.some(Boolean)) errors.passagePoints = pointErrors;
  if (values.passagePoints.length > MAX_PASSAGE_POINTS) {
    errors.passagePointsList = `You can add at most ${MAX_PASSAGE_POINTS} passage points.`;
  }

  let departure = null;
  if (!values.departureAt) {
    errors.departureAt = "Enter the planned departure date and time.";
  } else {
    const iso = hutDateTimeToIso(values.departureAt);
    if (!iso) {
      errors.departureAt = "Enter a valid departure date and time.";
    } else {
      departure = new Date(iso);
      //A hike must be registered before it starts
      if (departure.getTime() <= now.getTime()) {
        errors.departureAt = "The departure must be in the future.";
      }
    }
  }

  if (!values.expectedReturnAt) {
    errors.expectedReturnAt = "Enter the expected return date and time.";
  } else {
    const iso = hutDateTimeToIso(values.expectedReturnAt);
    if (!iso) {
      errors.expectedReturnAt = "Enter a valid return date and time.";
    } else {
      const expectedReturn = new Date(iso);
      if (departure && expectedReturn.getTime() <= departure.getTime()) {
        errors.expectedReturnAt = "The expected return must be after the departure.";
      } else if (expectedReturn.getTime() <= now.getTime()) {
        errors.expectedReturnAt = "The expected return must be in the future.";
      }
    }
  }

  return errors;
};

//The body of POST /api/v1/hikes: trimmed text, times with the hut offset
export const toHikePayload = (values) => ({
  destination: values.destination.trim(),
  route: values.route.trim(),
  passagePoints: values.passagePoints.map((point) => point.trim()),
  departureAt: hutDateTimeToIso(values.departureAt),
  expectedReturnAt: hutDateTimeToIso(values.expectedReturnAt),
});

//A predefined hike copied into the form: the times stay as the hiker entered them
export const applyPredefinedHike = (values, predefined) => ({
  ...values,
  destination: predefined.destination,
  route: predefined.route,
  passagePoints: [...(predefined.passagePoints ?? [])].slice(0, MAX_PASSAGE_POINTS),
});

//True when the form holds something the hiker would lose
export const isHikeFormDirty = (values) =>
  Boolean(
    values.destination.trim() ||
      values.route.trim() ||
      values.passagePoints.length > 0 ||
      values.departureAt ||
      values.expectedReturnAt,
  );

const KNOWN_HIKE_STATUSES = new Set(["planned", "in_progress", "completed", "cancelled"]);

// State of a hike for the "My hikes" list: uses the server `status` when present,
// with a fallback for partial objects in unit tests.
export const hikeStatus = (hike, now = new Date()) => {
  if (hike?.status && KNOWN_HIKE_STATUSES.has(hike.status)) {
    return hike.status;
  }
  if (hike?.completedAt) {
    return new Date(hike.completedAt).getTime() < new Date(hike.departureAt).getTime()
      ? "cancelled"
      : "completed";
  }
  return new Date(hike.departureAt).getTime() > now.getTime() ? "planned" : "in_progress";
};

//The state of an active hike for staff (MH-21): the server decides it, with its own clock
export const activeHikeStatus = (hike) => {
  if (hike.missing) return "missing";
  return hike.overdue ? "late" : "in-progress";
};

//The API considers a hiker missing 2 hours after the expected return
const MISSING_AFTER_MINUTES = 120;

/**
 * How late an overdue hike is: "50 min", "2 h 40 min", "1 day 3 h".
 * The browser clock may differ from the server's: the result never contradicts `missing`.
 */
export const lateLabel = (hike, now = new Date()) => {
  const elapsed = Math.floor((now.getTime() - new Date(hike.expectedReturnAt).getTime()) / 60000);
  const total = hike.missing
    ? Math.max(elapsed, MISSING_AFTER_MINUTES)
    : Math.min(Math.max(elapsed, 0), MISSING_AFTER_MINUTES - 1);

  if (total < 1) return "less than 1 min";
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  const parts =
    days > 0
      ? [`${days} ${days === 1 ? "day" : "days"}`, hours && `${hours} h`]
      : [hours && `${hours} h`, minutes && `${minutes} min`];
  return parts.filter(Boolean).join(" ");
};

// True when the server marks the active hike as past its expected return time
export const isHikeOverdue = (hike) =>
  hikeStatus(hike) === "in_progress" && Boolean(hike?.overdue);
