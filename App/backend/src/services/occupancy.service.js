import occupancyRepository from "../database/occupancy.repository.js";
import { BadRequestError } from "../errors/ErrorClass.js";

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

// Check from and to and return them unchanged, ready for the query.
function validatePeriod(from, to) {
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

// Group the table rows by slot and compute the slot totals from its tables.
function mapOccupancy(rows) {
  const slots = [];
  let current = null;
  for (const row of rows) {
    if (current?.id !== row.id) {
      current = {
        id: row.id,
        startAt: row.start_at.toISOString(),
        endAt: row.end_at.toISOString(),
        totalSeats: 0,
        bookedSeats: 0,
        freeSeats: 0,
        reservationCount: row.reservation_count,
        tables: [],
      };
      slots.push(current);
    }
    // A slot without tables comes back as a single row with NULL table columns.
    if (row.table_number === null) {
      continue;
    }

    const bookedSeats = row.seats - row.free_seats;
    current.tables.push({
      tableNumber: row.table_number,
      seats: row.seats,
      bookedSeats,
      freeSeats: row.free_seats,
    });
    current.totalSeats += row.seats;
    current.bookedSeats += bookedSeats;
    current.freeSeats += row.free_seats;
  }
  return slots;
}

// MH-12: occupancy of every slot that starts between from and to (hut local time), past slots included.
async function getOccupancy(from, to) {
  const period = validatePeriod(from, to);
  const rows = await occupancyRepository.findOccupancyRows(period.from, period.to);
  return mapOccupancy(rows);
}

export default { getOccupancy };
