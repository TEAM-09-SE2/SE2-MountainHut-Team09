import pool from "./connection.js";

// MH-12: one row per table of each slot that starts in the period (hut local time).
// The confirmed bookings of the slot are counted in the same statement, so the totals
// of a slot and of its tables come from the same snapshot. The query takes no locks.
const FIND_OCCUPANCY_QUERY = `
  SELECT s.id, s.start_at, s.end_at,
         (SELECT COUNT(*)
          FROM reservation r
          WHERE r.slot_id = s.id AND r.status = 'confirmed')::int AS reservation_count,
         f.table_number,
         f.seats,
         f.free_seats::int AS free_seats
  FROM slot s
  LEFT JOIN slot_table_free f ON f.slot_id = s.id
  WHERE (s.start_at AT TIME ZONE 'Europe/Rome')::date BETWEEN $1::date AND $2::date
  ORDER BY s.start_at, s.id, f.table_number
`;

// Return the raw rows of the occupancy query; the service groups them by slot.
async function findOccupancyRows(from, to) {
  const { rows } = await pool.query(FIND_OCCUPANCY_QUERY, [from, to]);
  return rows;
}

export default { findOccupancyRows };
