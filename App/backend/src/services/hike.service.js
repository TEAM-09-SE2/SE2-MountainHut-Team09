import hikeRepository from "../database/hike.repository.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnprocessableEntityError,
} from "../errors/ErrorClass.js";
import { isPositivePostgresInteger } from "../utils/reservationValidation.js";

const ERROR_INVALID_INPUT = "INVALID_INPUT";
const ERROR_DEPARTURE_IN_PAST = "DEPARTURE_IN_PAST";
const ERROR_OVERLAPPING_HIKE = "OVERLAPPING_HIKE";
const ERROR_HIKE_NOT_FOUND = "HIKE_NOT_FOUND";
const ERROR_HIKE_ALREADY_COMPLETED = "HIKE_ALREADY_COMPLETED";

const NUL_CHAR = "\u0000";
const MAX_DESTINATION_LENGTH = 200;
const MAX_ROUTE_LENGTH = 1000;
const MAX_PASSAGE_POINTS = 20;
const MAX_PASSAGE_POINT_LENGTH = 100;

const ISO_WITH_OFFSET_REGEX =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i;

function throwInvalidInput(message) {
  throw new BadRequestError(message, ERROR_INVALID_INPUT);
}

function validateTrimmedString(value, fieldName, maxLength) {
  if (typeof value !== "string") {
    throwInvalidInput(`${fieldName} is required.`);
  }

  if (value.includes(NUL_CHAR)) {
    throwInvalidInput(`${fieldName} cannot contain NUL characters.`);
  }

  const trimmed = value.trim();
  const charCount = [...trimmed].length;
  if (charCount < 1 || charCount > maxLength) {
    throwInvalidInput(
      `${fieldName} must be between 1 and ${maxLength} characters.`,
    );
  }

  return trimmed;
}

function validatePassagePoints(passagePoints) {
  if (passagePoints === undefined || passagePoints === null) {
    return [];
  }

  if (!Array.isArray(passagePoints)) {
    throwInvalidInput("passagePoints must be an array of strings.");
  }

  if (passagePoints.length > MAX_PASSAGE_POINTS) {
    throwInvalidInput(
      `passagePoints cannot contain more than ${MAX_PASSAGE_POINTS} items.`,
    );
  }

  return passagePoints.map((point) =>
    validateTrimmedString(
      point,
      "Each passage point",
      MAX_PASSAGE_POINT_LENGTH,
    ),
  );
}

function parseIsoDateTimeWithOffset(value, fieldName) {
  if (typeof value !== "string") {
    throwInvalidInput(
      `${fieldName} must be a valid ISO 8601 date-time with an offset.`,
    );
  }

  const match = ISO_WITH_OFFSET_REGEX.exec(value);
  if (!match) {
    throwInvalidInput(
      `${fieldName} must be a valid ISO 8601 date-time with an offset.`,
    );
  }

  const [, datePart, hourStr, minStr, secStr] = match;
  const hour = Number(hourStr);
  const minute = Number(minStr);
  const second = Number(secStr);
  if (hour > 23 || minute > 59 || second > 59) {
    throwInvalidInput(`${fieldName} contains an invalid time.`);
  }

  // Reject impossible calendar days such as 2026-02-30 or 2026-11-31
  const dateOnlyMs = Date.parse(`${datePart}T00:00:00Z`);
  if (
    Number.isNaN(dateOnlyMs) ||
    !new Date(dateOnlyMs).toISOString().startsWith(datePart)
  ) {
    throwInvalidInput(`${fieldName} contains an invalid calendar date.`);
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throwInvalidInput(`${fieldName} is not a valid date-time.`);
  }

  return parsed;
}

function validateAndNormalizeHikeInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throwInvalidInput("Request body must be a JSON object.");
  }

  const destination = validateTrimmedString(
    input.destination,
    "destination",
    MAX_DESTINATION_LENGTH,
  );
  const route = validateTrimmedString(
    input.route,
    "route",
    MAX_ROUTE_LENGTH,
  );
  const passagePoints = validatePassagePoints(input.passagePoints);

  const parsedDeparture = parseIsoDateTimeWithOffset(
    input.departureAt,
    "departureAt",
  );
  const parsedExpectedReturn = parseIsoDateTimeWithOffset(
    input.expectedReturnAt,
    "expectedReturnAt",
  );

  if (parsedExpectedReturn.getTime() <= parsedDeparture.getTime()) {
    throwInvalidInput("expectedReturnAt must be after departureAt.");
  }

  return {
    destination,
    route,
    passagePoints,
    departureAt: parsedDeparture.toISOString(),
    expectedReturnAt: parsedExpectedReturn.toISOString(),
  };
}

// MH-20: list predefined hike templates
async function getPredefinedHikes() {
  return hikeRepository.findAllPredefinedHikes();
}

// MH-20: validate and register a planned hike for the logged-in hiker
async function registerHike(hikerId, input) {
  const normalized = validateAndNormalizeHikeInput(input);

  const { departureOk, noOverlap, hike } = await hikeRepository.createHike({
    hikerId,
    ...normalized,
  });

  if (!departureOk) {
    throw new UnprocessableEntityError(
      "departureAt must be in the future.",
      ERROR_DEPARTURE_IN_PAST,
    );
  }

  if (!noOverlap) {
    throw new ConflictError(
      "You already have an overlapping hike registered in this time window.",
      ERROR_OVERLAPPING_HIKE,
    );
  }

  return hike;
}

// MH-20: list hikes registered by the logged-in hiker
async function getMyHikes(hikerId) {
  return hikeRepository.findHikesByHikerId(hikerId);
}

// The :id path parameter: digits only, so "1e3", " 7" or "7.0" are refused
function parseHikeId(value) {
  const hikeId =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : Number.NaN;
  if (!isPositivePostgresInteger(hikeId)) {
    throwInvalidInput("Hike id must be an integer greater than 0.");
  }
  return hikeId;
}

// MH-22: the logged-in hiker marks their own hike as completed, at any time;
// before the departure this cancels the hike. A hike is completed only once.
async function completeHike(hikerId, rawHikeId) {
  const hikeId = parseHikeId(rawHikeId);

  const { found, hike } = await hikeRepository.completeHike(hikerId, hikeId);

  // Same answer for another hiker's hike, so hike ids of others are not revealed
  if (!found) {
    throw new NotFoundError("The hike does not exist.", ERROR_HIKE_NOT_FOUND);
  }

  if (!hike) {
    throw new ConflictError(
      "The hike is already completed or cancelled.",
      ERROR_HIKE_ALREADY_COMPLETED,
    );
  }

  return hike;
}

export default {
  getPredefinedHikes,
  registerHike,
  getMyHikes,
  completeHike,
};