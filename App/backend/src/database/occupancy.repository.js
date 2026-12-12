import pool from "./connection.js";

// MH-12: one row per table of each slot that starts in the period (hut local time).
// The confirmed bookings are counted once per slot in a CTE and joined by slot_id, so the
// count is not repeated for every table row. Everything runs in one statement, so the totals
// of a slot and of its tables come from the same snapshot. The query takes no locks.
const FIND_OCCUPANCY_QUERY = `
  WITH counts AS (
    SELECT slot_id, COUNT(*)::int AS n
    FROM reservation
    WHERE status = 'confirmed'
    GROUP BY slot_id
  )
  SELECT s.id, s.start_at, s.end_at,
         COALESCE(c.n, 0) AS reservation_count,
         f.table_number,
         f.seats,
         f.free_seats::int AS free_seats
  FROM slot s
  LEFT JOIN counts c ON c.slot_id = s.id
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
