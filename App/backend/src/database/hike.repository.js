import pool from "./connection.js";

const FIND_PREDEFINED_HIKES_QUERY = `
  SELECT id, destination, route, passage_points
  FROM predefined_hike
  ORDER BY destination ASC, id ASC
`;

// MH-20 + MH-23: register a hike only if departure_at > now() (DB clock) and no overlapping hike exists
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
    INSERT INTO hike (
      hiker_id,
      destination,
      route,
      passage_points,
      departure_at,
      expected_return_at,
      party_size
    )
    SELECT $1, $2, $3, $4::text[], $5::timestamptz, $6::timestamptz, $7::integer
    FROM checks
    WHERE departure_ok AND no_overlap
    RETURNING
      id,
      destination,
      route,
      passage_points,
      departure_at,
      expected_return_at,
      created_at,
      party_size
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
         i.party_size
  FROM checks c
  LEFT JOIN inserted i ON true
`;

const INSERT_PARTY_MEMBER_QUERY = `
  INSERT INTO hike_party_member (hike_id, first_name, last_name, phone)
  VALUES ($1, $2, $3, $4)
  RETURNING id, hike_id, first_name, last_name, phone
`;

const LOCK_HIKE_FOR_PARTY_UPDATE_QUERY = `
  SELECT
    id,
    destination,
    route,
    passage_points,
    departure_at,
    expected_return_at,
    created_at,
    completed_at,
    party_size,
    (departure_at > now()) AS departure_ok
  FROM hike
  WHERE id = $1 AND hiker_id = $2
  FOR UPDATE
`;

const UPDATE_HIKE_PARTY_SIZE_QUERY = `
  UPDATE hike
  SET party_size = $1::integer
  WHERE id = $2
  RETURNING
    id,
    destination,
    route,
    passage_points,
    departure_at,
    expected_return_at,
    created_at,
    party_size
`;

const DELETE_PARTY_MEMBERS_BY_HIKE_ID_QUERY = `
  DELETE FROM hike_party_member
  WHERE hike_id = $1
`;

const FIND_HIKES_BY_HIKER_QUERY = `
  SELECT
    id,
    destination,
    route,
    passage_points,
    departure_at,
    expected_return_at,
    created_at,
    party_size
  FROM hike
  WHERE hiker_id = $1
  ORDER BY departure_at DESC, id DESC
`;

const FIND_PARTY_MEMBERS_BY_HIKE_IDS_QUERY = `
  SELECT id, hike_id, first_name, last_name, phone
  FROM hike_party_member
  WHERE hike_id = ANY($1::int[])
  ORDER BY id ASC
`;

function mapPredefinedHike(row) {
  return {
    id: row.id,
    destination: row.destination,
    route: row.route,
    passagePoints: row.passage_points ?? [],
  };
}

function mapPartyMember(row) {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone ?? null,
  };
}

function mapHike(row, partyMembers = []) {
  return {
    id: row.id,
    destination: row.destination,
    route: row.route,
    passagePoints: row.passage_points ?? [],
    departureAt: new Date(row.departure_at).toISOString(),
    expectedReturnAt: new Date(row.expected_return_at).toISOString(),
    createdAt: new Date(row.created_at).toISOString(),
    partySize: row.party_size ?? null,
    partyMembers,
  };
}

async function insertPartyMembers(client, hikeId, partyMembers) {
  const inserted = [];
  for (const member of partyMembers) {
    const { rows } = await client.query(INSERT_PARTY_MEMBER_QUERY, [
      hikeId,
      member.firstName,
      member.lastName,
      member.phone,
    ]);
    inserted.push(mapPartyMember(rows[0]));
  }
  return inserted;
}

// MH-20: list all predefined hikes ordered by destination
async function findAllPredefinedHikes() {
  const { rows } = await pool.query(FIND_PREDEFINED_HIKES_QUERY);
  return rows.map(mapPredefinedHike);
}

// MH-20 + MH-23: register a hike and its party members atomically in one transaction
async function createHike({
  hikerId,
  destination,
  route,
  passagePoints,
  departureAt,
  expectedReturnAt,
  partySize = null,
  partyMembers = [],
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
      partySize,
    ]);

    const row = rows[0];
    let savedMembers = [];
    if (row.id !== null && partyMembers.length > 0) {
      savedMembers = await insertPartyMembers(client, row.id, partyMembers);
    }

    await client.query("COMMIT");

    return {
      departureOk: row.departure_ok,
      noOverlap: row.no_overlap,
      hike: row.id === null ? null : mapHike(row, savedMembers),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// MH-23: update partySize and partyMembers atomically before hike departureAt
async function updateHikeParty({
  hikeId,
  hikerId,
  partySize = null,
  partyMembers = [],
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: lockRows } = await client.query(
      LOCK_HIKE_FOR_PARTY_UPDATE_QUERY,
      [hikeId, hikerId],
    );

    if (lockRows.length === 0) {
      await client.query("ROLLBACK");
      return { found: false, notCompleted: false, departureOk: false, hike: null };
    }

    const lockedHike = lockRows[0];
    if (lockedHike.completed_at !== null) {
      await client.query("ROLLBACK");
      return { found: true, notCompleted: false, departureOk: false, hike: null };
    }

    if (!lockedHike.departure_ok) {
      await client.query("ROLLBACK");
      return { found: true, notCompleted: true, departureOk: false, hike: null };
    }

    const { rows: updatedRows } = await client.query(
      UPDATE_HIKE_PARTY_SIZE_QUERY,
      [partySize, hikeId],
    );
    await client.query(DELETE_PARTY_MEMBERS_BY_HIKE_ID_QUERY, [hikeId]);

    const savedMembers =
      partyMembers.length > 0
        ? await insertPartyMembers(client, hikeId, partyMembers)
        : [];

    await client.query("COMMIT");

    return {
      found: true,
      notCompleted: true,
      departureOk: true,
      hike: mapHike(updatedRows[0], savedMembers),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// MH-20 + MH-23: list all hikes registered by a specific hiker with their party members
async function findHikesByHikerId(hikerId) {
  const { rows: hikeRows } = await pool.query(FIND_HIKES_BY_HIKER_QUERY, [
    hikerId,
  ]);

  if (hikeRows.length === 0) {
    return [];
  }

  const hikeIds = hikeRows.map((row) => row.id);
  const { rows: memberRows } = await pool.query(
    FIND_PARTY_MEMBERS_BY_HIKE_IDS_QUERY,
    [hikeIds],
  );

  const membersByHikeId = new Map();
  for (const memberRow of memberRows) {
    const list = membersByHikeId.get(memberRow.hike_id) ?? [];
    list.push(mapPartyMember(memberRow));
    membersByHikeId.set(memberRow.hike_id, list);
  }

  return hikeRows.map((row) =>
    mapHike(row, membersByHikeId.get(row.id) ?? []),
  );
}

export default {
  findAllPredefinedHikes,
  createHike,
  updateHikeParty,
  findHikesByHikerId,
};