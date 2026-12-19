import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import app from "../../src/app.js";
import pool from "../../src/database/connection.js";
import { hashPassword } from "../../src/utils/cryptoUtils.js";

import { apiBaseUrl, closeHttpServer, loginCookie, restoreEnv, saveEnv } from "../helpers/e2eServer.js";
import { purgeTestUsers } from "../helpers/testData.js";

const TEST_EMAIL_PATTERN = "hike-party-e2e-%";
const PASSWORD = "password123";
const HOUR = 60 * 60 * 1000;
const originalEnv = saveEnv(["JWT_SECRET"]);
const server = app.listen(0, "127.0.0.1");
let baseUrl;
let ada;
let grace;
let giulia;
let nextStart = 24;

const marco = { firstName: "Marco", lastName: "Neri", phone: "3337654321" };
const elena = { firstName: "Elena", lastName: "Bianchi", phone: null };
const luca = { firstName: "Luca", lastName: "Verdi", phone: "0111234567" };

const inHours = (hours) => new Date(Date.now() + hours * HOUR).toISOString();

// Returns a new future time window, after all the ones given before, so hikes of the same hiker never overlap by chance.
function nextWindow(length = 8) {
  const start = nextStart;
  nextStart += length + 2;
  return { departureAt: inHours(start), expectedReturnAt: inHours(start + length) };
}

async function purgeTestData() {
  await pool.query(
    "DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)",
    [TEST_EMAIL_PATTERN],
  );
  await purgeTestUsers(TEST_EMAIL_PATTERN);
}

async function createUser(role, firstName, lastName) {
  const email = `hike-party-e2e-${randomUUID()}@example.com`;
  const { salt, hash } = hashPassword(PASSWORD);
  const { rows: [user] } = await pool.query(
    "INSERT INTO app_user (email, password_hash, salt, first_name, last_name, role) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    [email, hash, salt, firstName, lastName, role],
  );
  const cookie = await loginCookie(baseUrl, email, PASSWORD);
  return { id: user.id, email, cookie };
}

async function request(method, path, user, body) {
  const headers = {};
  if (user) headers.cookie = user.cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  assert.match(response.headers.get("content-type"), /^application\/json/);
  return { status: response.status, body: await response.json() };
}

const validHike = (overrides = {}) => ({
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  ...nextWindow(),
  ...overrides,
});

async function registerHike(user, overrides) {
  const response = await request("POST", "/hikes", user, validHike(overrides));
  assert.equal(response.status, 201);
  return response.body;
}

// Inserts a hike with one member directly, so its departure can be in the past and it can be completed.
async function insertHike(hikerId, { departureInHours, completedInHours = null }) {
  const { rows: [hike] } = await pool.query(
    `INSERT INTO hike (hiker_id, destination, route, departure_at, expected_return_at, completed_at, party_size)
     VALUES ($1, 'Monviso summit', 'Via the Chiaretto lake', $2, $3, $4, 2) RETURNING id`,
    [hikerId, inHours(departureInHours), inHours(departureInHours + 6), completedInHours === null ? null : inHours(completedInHours)],
  );
  await pool.query(
    "INSERT INTO hike_party_member (hike_id, first_name, last_name, phone) VALUES ($1, 'Marco', 'Neri', '3337654321')",
    [hike.id],
  );
  return hike.id;
}

const partyOf = ({ partySize, partyMembers }) => ({ partySize, partyMembers });
const withoutIds = (members) => members.map(({ id, ...member }) => member);

// The party of a hike as the hiker sees it in GET /me/hikes.
async function listedParty(user, hikeId) {
  const response = await request("GET", "/me/hikes", user);
  assert.equal(response.status, 200);
  return partyOf(response.body.find((hike) => hike.id === hikeId));
}

const storedMemberIds = async (hikeId) =>
  (await pool.query("SELECT id FROM hike_party_member WHERE hike_id = $1 ORDER BY id", [hikeId])).rows.map((row) => row.id);

const counts = async (hikerId) => {
  const { rows: [row] } = await pool.query(
    `SELECT (SELECT count(*) FROM hike WHERE hiker_id = $1)::int AS hikes,
            (SELECT count(*) FROM hike_party_member m JOIN hike h ON h.id = m.hike_id WHERE h.hiker_id = $1)::int AS members`,
    [hikerId],
  );
  return row;
};

function assertError(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.body.error, code);
}

before(async () => {
  baseUrl = await apiBaseUrl(server);
  process.env.JWT_SECRET = "hike-party-e2e-test-secret";

  await purgeTestData();
  ada = await createUser("hiker", "Ada", "Lovelace");
  grace = await createUser("hiker", "Grace", "Hopper");
  giulia = await createUser("employee", "Giulia", "Bianchi");
});

beforeEach(() => {
  mock.method(console, "error", () => {});
});

afterEach(() => {
  mock.reset();
});

after(async () => {
  try {
    await purgeTestData();
  } finally {
    await closeHttpServer(server);
    await pool.end();
    restoreEnv(originalEnv);
  }
});

void describe("POST /api/v1/hikes with a party end-to-end", () => {
  // Verifies a hiker registers a hike with the party size and the members, and sees the same party in their hikes.
  void it("answers 201 with the party and lists it in the hiker's hikes", async () => {
    const hike = await registerHike(ada, {
      partySize: 4,
      partyMembers: [{ firstName: " Marco ", lastName: "Neri ", phone: "3337654321" }, { firstName: "Elena", lastName: "Bianchi" }, luca],
    });

    assert.equal(hike.partySize, 4);
    assert.deepEqual(withoutIds(hike.partyMembers), [marco, elena, luca]);
    assert.deepEqual(hike.partyMembers.map((member) => member.id), await storedMemberIds(hike.id));
    assert.deepEqual(await listedParty(ada, hike.id), partyOf(hike));
  });

  // Verifies a hike can be registered without any information about the party.
  void it("answers 201 without party information", async () => {
    const hike = await registerHike(ada, { partyMembers: [] });

    assert.deepEqual(partyOf(hike), { partySize: null, partyMembers: [] });
    assert.deepEqual(await listedParty(ada, hike.id), { partySize: null, partyMembers: [] });
  });

  // Verifies a hike can be registered with the number of people and the details of only some of them.
  void it("answers 201 with partial details of the party", async () => {
    const hike = await registerHike(ada, { partySize: 5, partyMembers: [elena] });

    assert.deepEqual(await listedParty(ada, hike.id), { partySize: 5, partyMembers: [{ id: hike.partyMembers[0].id, ...elena }] });
  });

  // Verifies an invalid party is refused with 400 and neither the hike nor any member is stored.
  void it("answers 400 INVALID_INPUT for an invalid party and stores nothing", async () => {
    const before = await counts(grace.id);

    for (const party of [
      { partySize: 2, partyMembers: [marco, elena] },
      { partyMembers: [marco] },
      { partySize: 3, partyMembers: [{ firstName: "Marco" }] },
      { partySize: 3, partyMembers: [{ ...marco, phone: "33376543210" }] },
    ]) {
      assertError(await request("POST", "/hikes", grace, validHike(party)), 400, "INVALID_INPUT");
    }
    assert.deepEqual(await counts(grace.id), before);
  });
});

void describe("PUT /api/v1/hikes/:id/party end-to-end", () => {
  // Verifies the hiker replaces the party before departure and sees the new one in their hikes, without the old members.
  void it("answers 200 and replaces the party", async () => {
    const hike = await registerHike(ada, { partySize: 3, partyMembers: [marco, elena] });

    const response = await request("PUT", `/hikes/${hike.id}/party`, ada, { partySize: 4, partyMembers: [luca, elena] });

    assert.equal(response.status, 200);
    assert.equal(response.body.id, hike.id);
    assert.equal(response.body.departureAt, hike.departureAt);
    assert.equal(response.body.partySize, 4);
    assert.deepEqual(withoutIds(response.body.partyMembers), [luca, elena]);
    assert.deepEqual(await storedMemberIds(hike.id), response.body.partyMembers.map((member) => member.id));
    assert.deepEqual(await listedParty(ada, hike.id), partyOf(response.body));
  });

  // Verifies a hike registered without a party can get one before departure.
  void it("answers 200 and adds a party to a hike registered without one", async () => {
    const hike = await registerHike(ada);

    const response = await request("PUT", `/hikes/${hike.id}/party`, ada, { partySize: 2, partyMembers: [marco] });

    assert.equal(response.status, 200);
    assert.deepEqual(withoutIds((await listedParty(ada, hike.id)).partyMembers), [marco]);
  });

  // Verifies the body is the whole party: sending only the size removes the members.
  void it("answers 200 and removes the members when only the size is sent", async () => {
    const hike = await registerHike(ada, { partySize: 3, partyMembers: [marco, elena] });

    const response = await request("PUT", `/hikes/${hike.id}/party`, ada, { partySize: 2 });

    assert.equal(response.status, 200);
    assert.deepEqual(await listedParty(ada, hike.id), { partySize: 2, partyMembers: [] });
  });

  // Verifies the party of another hiker's hike cannot be changed.
  void it("answers 404 HIKE_NOT_FOUND for the hike of another hiker", async () => {
    const hike = await registerHike(ada, { partySize: 2, partyMembers: [marco] });

    assertError(await request("PUT", `/hikes/${hike.id}/party`, grace, { partySize: 3, partyMembers: [elena, luca] }), 404, "HIKE_NOT_FOUND");
    assert.deepEqual(await listedParty(ada, hike.id), partyOf(hike));
  });

  // Verifies a hike that does not exist is answered with 404.
  void it("answers 404 HIKE_NOT_FOUND for a hike that does not exist", async () => {
    assertError(await request("PUT", "/hikes/2147483647/party", ada, { partySize: 2 }), 404, "HIKE_NOT_FOUND");
  });

  // Verifies the party cannot be changed once the hike has started.
  void it("answers 422 DEPARTURE_IN_PAST for a hike that has started", async () => {
    const hikeId = await insertHike(grace.id, { departureInHours: -2 });
    const before = await listedParty(grace, hikeId);

    assertError(await request("PUT", `/hikes/${hikeId}/party`, grace, { partySize: 3, partyMembers: [elena] }), 422, "DEPARTURE_IN_PAST");
    assert.deepEqual(await listedParty(grace, hikeId), before);
  });

  // Verifies the party of a hike cancelled before its departure cannot be changed.
  void it("answers 409 HIKE_ALREADY_COMPLETED for a cancelled hike", async () => {
    const hikeId = await insertHike(grace.id, { departureInHours: 200, completedInHours: -1 });
    const before = await listedParty(grace, hikeId);

    assertError(await request("PUT", `/hikes/${hikeId}/party`, grace, { partySize: 3 }), 409, "HIKE_ALREADY_COMPLETED");
    assert.deepEqual(await listedParty(grace, hikeId), before);
  });

  // Verifies an invalid request is refused with 400 and the party is not changed.
  void it("answers 400 INVALID_INPUT for an invalid request and keeps the party", async () => {
    const hike = await registerHike(ada, { partySize: 3, partyMembers: [marco] });

    assertError(await request("PUT", "/hikes/abc/party", ada, { partySize: 2 }), 400, "INVALID_INPUT");
    assertError(await request("PUT", `/hikes/${hike.id}/party`, ada, { partySize: 2, route: "Via the north face" }), 400, "INVALID_INPUT");
    assertError(await request("PUT", `/hikes/${hike.id}/party`, ada, { partySize: 2, partyMembers: [marco, elena] }), 400, "INVALID_INPUT");
    assert.deepEqual(await listedParty(ada, hike.id), partyOf(hike));
  });

  // Verifies the API requires a login.
  void it("answers 401 NOT_AUTHENTICATED without a login", async () => {
    const hike = await registerHike(ada, { partySize: 2 });

    assertError(await request("PUT", `/hikes/${hike.id}/party`, undefined, { partySize: 3 }), 401, "NOT_AUTHENTICATED");
    assert.equal((await listedParty(ada, hike.id)).partySize, 2);
  });

  // Verifies staff cannot change the party of a hike.
  void it("answers 403 FORBIDDEN_ROLE to staff", async () => {
    const hike = await registerHike(ada, { partySize: 2 });

    assertError(await request("PUT", `/hikes/${hike.id}/party`, giulia, { partySize: 3 }), 403, "FORBIDDEN_ROLE");
    assert.equal((await listedParty(ada, hike.id)).partySize, 2);
  });
});
