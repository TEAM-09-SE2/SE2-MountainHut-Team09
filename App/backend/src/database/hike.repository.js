import pool from "./connection.js";

const FIND_PREDEFINED_HIKES_QUERY = `
  SELECT id, destination, route, passage_points
  FROM predefined_hike
  ORDER BY destination ASC, id ASC
`;

const CREATE_HIKE_QUERY = `
  INSERT INTO hike (hiker_id, destination, route, passage_points, departure_at, expected_return_at)
  SELECT $1, $2, $3, $4::text[], $5::timestamptz, $6::timestamptz
  WHERE $6::timestamptz > now()
  RETURNING id, destination, route, passage_points, departure_at, expected_return_at, created_at
`;

const FIND_HIKES_BY_HIKER_QUERY = `
  SELECT id, destination, route, passage_points, departure_at, expected_return_at, created_at
  FROM hike
  WHERE hiker_id = $1
  ORDER BY departure_at DESC, id DESC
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

// MH-20: list all predefined hikes ordered by destination
async function findAllPredefinedHikes() {
  const { rows } = await pool.query(FIND_PREDEFINED_HIKES_QUERY);
  return rows.map(mapPredefinedHike);
}

// MH-20: register a hike only if expected_return_at is in the future (DB clock)
async function createHike({
  hikerId,
  destination,
  route,
  passagePoints,
  departureAt,
  expectedReturnAt,
}) {
  const { rows } = await pool.query(CREATE_HIKE_QUERY, [
    hikerId,
    destination,
    route,
    passagePoints,
    departureAt,
    expectedReturnAt,
  ]);

  if (rows.length === 0) {
    return null;
  }

  return mapHike(rows[0]);
}

// MH-20: list all hikes registered by a specific hiker, latest departure first
async function findHikesByHikerId(hikerId) {
  const { rows } = await pool.query(FIND_HIKES_BY_HIKER_QUERY, [hikerId]);
  return rows.map(mapHike);
}

export default {
  findAllPredefinedHikes,
  createHike,
  findHikesByHikerId,
};