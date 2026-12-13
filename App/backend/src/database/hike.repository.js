import pool from "./connection.js";

const FIND_PREDEFINED_HIKES_QUERY = `
  SELECT id, destination, route, passage_points
  FROM predefined_hike
  ORDER BY destination ASC, id ASC
`;

// MH-22: completion time and state of a hike, with the DB clock. Completed before the
// departure = cancelled; overdue = not completed and the expected return has passed (as MH-21)
const HIKE_STATE_COLUMNS = `
  completed_at,
  CASE
    WHEN completed_at IS NOT NULL AND completed_at < departure_at THEN 'cancelled'
    WHEN completed_at IS NOT NULL THEN 'completed'
    WHEN departure_at > now() THEN 'planned'
    ELSE 'in_progress'
  END AS status,
  (completed_at IS NULL AND expected_return_at <= now()) AS overdue
`;

// MH-20: register a hike only if departure_at > now() (DB clock) and no overlapping hike exists for the hiker
const CREATE_HIKE_QUERY = `
  WITH checks AS (
    SELECT
      $5::timestamptz > now() AS departure_ok,
      NOT EXISTS (
        SELECT 1
        FROM hike h
        WHERE h.hiker_id = $1
          AND h.departure_at < $6::timestamptz
          AND h.expected_return_at > $5::timestamptz
          -- MH-22: a completed hike counts only until completed_at, a cancelled one not at all
          AND (
            h.completed_at IS NULL
            OR (h.completed_at > h.departure_at AND h.completed_at > $5::timestamptz)
          )
      ) AS no_overlap
  ),
  inserted AS (
    INSERT INTO hike (hiker_id, destination, route, passage_points, departure_at, expected_return_at)
    SELECT $1, $2, $3, $4::text[], $5::timestamptz, $6::timestamptz
    FROM checks
    WHERE departure_ok AND no_overlap
    RETURNING id, destination, route, passage_points, departure_at, expected_return_at, created_at,
      ${HIKE_STATE_COLUMNS}
  )
  SELECT c.departure_ok,
         c.no_overlap,
         i.id,
         i.destination,
         i.route,
         i.passage_points,
         i.departure_at,
         i.expected_return_at,
         i.created_at,
         i.completed_at,
         i.status,
         i.overdue
  FROM checks c
  LEFT JOIN inserted i ON true
`;

const FIND_HIKES_BY_HIKER_QUERY = `
  SELECT id, destination, route, passage_points, departure_at, expected_return_at, created_at,
    ${HIKE_STATE_COLUMNS}
  FROM hike
  WHERE hiker_id = $1
  ORDER BY departure_at DESC, id DESC
`;

// MH-22: completed_at is set only once; WHERE completed_at IS NULL also makes a
// concurrent second request update nothing, after waiting for the first one's row lock
const COMPLETE_HIKE_QUERY = `
  UPDATE hike
  SET completed_at = now()
  WHERE id = $1
    AND hiker_id = $2
    AND completed_at IS NULL
  RETURNING id, destination, route, passage_points, departure_at, expected_return_at, created_at,
    ${HIKE_STATE_COLUMNS}
`;

const HIKE_OF_HIKER_EXISTS_QUERY = `
  SELECT 1
  FROM hike
  WHERE id = $1 AND hiker_id = $2
`;

function mapPredefinedHike(row) {
  return {
    id: row.id,
    destination: row.destination,
    route: row.route,
    passagePoints: row.passage_points ?? [],
  };
}

function mapHike(row) {
  return {
    id: row.id,
    destination: row.destination,
    route: row.route,
    passagePoints: row.passage_points ?? [],
    departureAt: new Date(row.departure_at).toISOString(),
    expectedReturnAt: new Date(row.expected_return_at).toISOString(),
    createdAt: new Date(row.created_at).toISOString(),
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
    status: row.status,
    overdue: row.overdue,
  };
}

// MH-20: list all predefined hikes ordered by destination
async function findAllPredefinedHikes() {
  const { rows } = await pool.query(FIND_PREDEFINED_HIKES_QUERY);
  return rows.map(mapPredefinedHike);
}

// MH-20: register a hike only if departure_at >= now() and expected_return_at > now() (DB clock)
async function createHike({
  hikerId,
  destination,
  route,
  passagePoints,
  departureAt,
  expectedReturnAt,
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('hike-overlap'), $1)",
      [hikerId],
    );
    const { rows } = await client.query(CREATE_HIKE_QUERY, [
      hikerId,
      destination,
      route,
      passagePoints,
      departureAt,
      expectedReturnAt,
    ]);
    await client.query("COMMIT");

    const row = rows[0];
    return {
      departureOk: row.departure_ok,
      noOverlap: row.no_overlap,
      hike: row.id === null ? null : mapHike(row),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// MH-20: list all hikes registered by a specific hiker, latest departure first
async function findHikesByHikerId(hikerId) {
  const { rows } = await pool.query(FIND_HIKES_BY_HIKER_QUERY, [hikerId]);
  return rows.map(mapHike);
}

// MH-22: mark a hike of the hiker as completed now (DB clock); a hike completed
// before its departure is cancelled. found is false when the hike does not exist or
// belongs to another hiker; hike is null when it was already completed
async function completeHike(hikerId, hikeId) {
  const { rows } = await pool.query(COMPLETE_HIKE_QUERY, [hikeId, hikerId]);
  if (rows.length > 0) {
    return { found: true, hike: mapHike(rows[0]) };
  }

  // Hikes are never deleted and never change hiker, so this tells the two cases apart
  const { rows: existing } = await pool.query(HIKE_OF_HIKER_EXISTS_QUERY, [
    hikeId,
    hikerId,
  ]);
  return { found: existing.length > 0, hike: null };
}

export default {
  findAllPredefinedHikes,
  createHike,
  findHikesByHikerId,
  completeHike,
};