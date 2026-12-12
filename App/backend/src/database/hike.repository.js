import pool from "./connection.js";
import { MISSING_AFTER_HOURS } from "../utils/hikeRules.js";

const FIND_PREDEFINED_HIKES_QUERY = `
  SELECT id, destination, route, passage_points
  FROM predefined_hike
  ORDER BY destination ASC, id ASC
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
      ) AS no_overlap
  ),
  inserted AS (
    INSERT INTO hike (hiker_id, destination, route, passage_points, departure_at, expected_return_at)
    SELECT $1, $2, $3, $4::text[], $5::timestamptz, $6::timestamptz
    FROM checks
    WHERE departure_ok AND no_overlap
    RETURNING id, destination, route, passage_points, departure_at, expected_return_at, created_at
  )
  SELECT c.departure_ok,
         c.no_overlap,
         i.id,
         i.destination,
         i.route,
         i.passage_points,
         i.departure_at,
         i.expected_return_at,
         i.created_at
  FROM checks c
  LEFT JOIN inserted i ON true
`;

const FIND_HIKES_BY_HIKER_QUERY = `
  SELECT id, destination, route, passage_points, departure_at, expected_return_at, created_at
  FROM hike
  WHERE hiker_id = $1
  ORDER BY departure_at DESC, id DESC
`;

const FIND_ACTIVE_HIKES_QUERY = `
  SELECT h.id,
         h.destination,
         h.route,
         h.passage_points,
         h.departure_at,
         h.expected_return_at,
         h.expected_return_at <= now() AS overdue,
         h.expected_return_at + make_interval(hours => $1::int) <= now() AS missing,
         h.party_size,
         u.id AS hiker_id,
         u.first_name,
         u.last_name,
         u.phone
  FROM hike h
  JOIN app_user u ON u.id = h.hiker_id
  WHERE h.departure_at <= now()
    AND h.completed_at IS NULL
  ORDER BY h.expected_return_at ASC, h.id ASC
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
  };
}

function mapActiveHike(row) {
  return {
    id: row.id,
    destination: row.destination,
    route: row.route,
    passagePoints: row.passage_points ?? [],
    departureAt: new Date(row.departure_at).toISOString(),
    expectedReturnAt: new Date(row.expected_return_at).toISOString(),
    overdue: row.overdue,
    missing: row.missing,
    partySize: row.party_size ?? null,
    hiker: {
      id: row.hiker_id,
      firstName: row.first_name,
      lastName: row.last_name,
      phone: row.phone ?? null,
    },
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

// MH-21: list the active hikes of all hikers, earliest expected return first
async function findActiveHikes() {
  const { rows } = await pool.query(FIND_ACTIVE_HIKES_QUERY, [
    MISSING_AFTER_HOURS,
  ]);
  return rows.map(mapActiveHike);
}

export default {
  findAllPredefinedHikes,
  createHike,
  findHikesByHikerId,
  findActiveHikes,
};