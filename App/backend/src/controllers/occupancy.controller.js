import { BadRequestError } from "../errors/ErrorClass.js";
import occupancyService from "../services/occupancy.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;
// The period is at most 31 days (to - from <= 30), so one request covers a month.
const MAX_PERIOD_DAYS = 31;

// Parse a YYYY-MM-DD string that is a real calendar day (rejects 2026-02-30); null otherwise.
// Year 0000 is valid in JavaScript but not in PostgreSQL, so it is rejected here.
function parseDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value.startsWith("0000")
  ) {
    return null;
  }
  const time = Date.parse(value);
  if (Number.isNaN(time) || !new Date(time).toISOString().startsWith(value)) {
    return null;
  }
  return time;
}

// Check from and to and return them unchanged, ready for the service.
function parsePeriod(query) {
  const { from, to } = query;
  const fromTime = parseDate(from);
  const toTime = parseDate(to);
  if (fromTime === null || toTime === null) {
    throw new BadRequestError(
      "from and to are required, format YYYY-MM-DD.",
      "INVALID_INPUT",
    );
  }
  if (toTime < fromTime) {
    throw new BadRequestError("to must not be before from.", "INVALID_INPUT");
  }
  // Both dates are UTC midnights, so the difference is a whole number of days.
  if ((toTime - fromTime) / DAY_MS > MAX_PERIOD_DAYS - 1) {
    throw new BadRequestError(
      `The period must be at most ${MAX_PERIOD_DAYS} days.`,
      "INVALID_INPUT",
    );
  }
  return { from, to };
}

// GET /api/v1/staff/occupancy?from=YYYY-MM-DD&to=YYYY-MM-DD (staff only)
async function getOccupancy(req, res) {
  const { from, to } = parsePeriod(req.query);
  const occupancy = await occupancyService.getOccupancy(from, to);
  res.status(200).json(occupancy);
}

export default { getOccupancy };
