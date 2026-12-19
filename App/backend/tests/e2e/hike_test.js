import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import app from "../../src/app.js";
import pool from "../../src/database/connection.js";
import { hashPassword } from "../../src/utils/cryptoUtils.js";

import { apiBaseUrl, closeHttpServer, loginCookie, restoreEnv, saveEnv } from "../helpers/e2eServer.js";
import { purgeTestUsers } from "../helpers/testData.js";

const TEST_EMAIL_PATTERN = "hike-e2e-%";
const PREDEFINED_PREFIX = "HikeE2E";
const PREDEFINED_DESTINATION = `${PREDEFINED_PREFIX} Monviso summit`;
const PASSWORD = "password123";
const HOUR = 60 * 60 * 1000;
const originalEnv = saveEnv(["JWT_SECRET"]);
const server = app.listen(0, "127.0.0.1");
let baseUrl;
let ada;
let grace;
let giulia;
let marco;
let nextStart = 24;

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
  await pool.query("DELETE FROM predefined_hike WHERE destination LIKE $1", [`${PREDEFINED_PREFIX}%`]);
  await purgeTestUsers(TEST_EMAIL_PATTERN);
}

async function createUser(role, firstName, lastName) {
  const email = `hike-e2e-${randomUUID()}@example.com`;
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

const storedHikeCount = async (hikerId) =>
  Number((await pool.query("SELECT count(*) FROM hike WHERE hiker_id = $1", [hikerId])).rows[0].count);

const validHike = (overrides = {}) => ({
  destination: "Monviso summit",
  route: "Via the lake",
  ...nextWindow(),
  ...overrides,
});

const predefinedHike = async (user) =>
  (await request("GET", "/predefined-hikes", user)).body.find((hike) => hike.destination === PREDEFINED_DESTINATION);

function assertError(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.body.error, code);
}

// Sends a hike that must be refused and checks the status, the error code and that nothing was stored.
async function assertRefused(body, status, code) {
  const before = await storedHikeCount(grace.id);

  assertError(await request("POST", "/hikes", grace, body), status, code);
  assert.equal(await storedHikeCount(grace.id), before);
}

before(async () => {
  baseUrl = await apiBaseUrl(server);
  process.env.JWT_SECRET = "hike-e2e-test-secret";

  await purgeTestData();
  ada = await createUser("hiker", "Ada", "Lovelace");
  grace = await createUser("hiker", "Grace", "Hopper");
  giulia = await createUser("employee", "Giulia", "Bianchi");
  marco = await createUser("warden", "Marco", "Rossi");
  await pool.query(
    "INSERT INTO predefined_hike (destination, route, passage_points) VALUES ($1, 'Via the Chiaretto lake', ARRAY['Chiaretto lake', 'Viso Mozzo'])",
    [PREDEFINED_DESTINATION],
  );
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

void describe("GET /api/v1/predefined-hikes end-to-end", () => {
  // Verifies a logged-in hiker can read the predefined hikes.
  void it("answers 200 with the predefined hikes", async () => {
    const response = await request("GET", "/predefined-hikes", ada);
    const hike = response.body.find((item) => item.destination === PREDEFINED_DESTINATION);

    assert.equal(response.status, 200);
    assert.deepEqual(hike, {
      id: hike.id,
      destination: PREDEFINED_DESTINATION,
      route: "Via the Chiaretto lake",
      passagePoints: ["Chiaretto lake", "Viso Mozzo"],
    });
  });

  // Verifies the API requires a login.
  void it("answers 401 NOT_AUTHENTICATED without a login", async () => {
    assertError(await request("GET", "/predefined-hikes"), 401, "NOT_AUTHENTICATED");
  });

  // Verifies staff cannot use the API.
  void it("answers 403 FORBIDDEN_ROLE to staff", async () => {
    assertError(await request("GET", "/predefined-hikes", giulia), 403, "FORBIDDEN_ROLE");
  });
});

void describe("POST /api/v1/hikes end-to-end", () => {
  // Verifies a hiker registers a hike copied from a predefined one, with an extra passage point and the times.
  void it("answers 201 with a hike copied from a predefined one", async () => {
    const template = await predefinedHike(ada);
    const body = {
      destination: template.destination,
      route: template.route,
      passagePoints: [...template.passagePoints, "Quintino Sella hut"],
      ...nextWindow(),
    };

    const response = await request("POST", "/hikes", ada, body);

    assert.equal(response.status, 201);
   assert.deepEqual(response.body, {
      id: response.body.id,
      ...body,
      createdAt: response.body.createdAt,
      partySize: null,
      partyMembers: [],
      completedAt: null,
      status: "planned",
      overdue: false,
    });
    // The saved hike is a copy: the predefined hike keeps its own passage points.
    assert.deepEqual((await predefinedHike(ada)).passagePoints, ["Chiaretto lake", "Viso Mozzo"]);
  });

  // Verifies invalid input is refused with 400 and nothing is stored.
  void it("answers 400 INVALID_INPUT for an invalid hike", async () => {
    await assertRefused(validHike({ route: "" }), 400, "INVALID_INPUT");
  });

  // Verifies a hike that has already started is refused with 422 and nothing is stored.
  void it("answers 422 DEPARTURE_IN_PAST for a departure in the past", async () => {
    await assertRefused(validHike({ departureAt: inHours(-1), expectedReturnAt: inHours(2) }), 422, "DEPARTURE_IN_PAST");
  });

  // Verifies a hike that overlaps another hike of the same hiker is refused with 409 and nothing is stored.
  void it("answers 409 OVERLAPPING_HIKE for an overlapping hike", async () => {
    const first = nextWindow();
    assert.equal((await request("POST", "/hikes", ada, validHike(first))).status, 201);
    const before = await storedHikeCount(ada.id);

    const response = await request("POST", "/hikes", ada, validHike({ departureAt: first.departureAt, expectedReturnAt: inHours(nextStart + 50) }));

    assertError(response, 409, "OVERLAPPING_HIKE");
    assert.equal(await storedHikeCount(ada.id), before);
  });

  // Verifies the API requires a login.
  void it("answers 401 NOT_AUTHENTICATED without a login", async () => {
    assertError(await request("POST", "/hikes", undefined, validHike()), 401, "NOT_AUTHENTICATED");
  });

  // Verifies staff cannot register hikes.
  void it("answers 403 FORBIDDEN_ROLE to staff", async () => {
    assertError(await request("POST", "/hikes", giulia, validHike()), 403, "FORBIDDEN_ROLE");
  });
});

void describe("GET /api/v1/me/hikes end-to-end", () => {
  // Verifies a hiker sees the hikes they registered.
  void it("answers 200 with the hikes of the logged-in hiker", async () => {
    const created = (await request("POST", "/hikes", ada, validHike({ destination: "Viso Mozzo" }))).body;

    const response = await request("GET", "/me/hikes", ada);

    assert.equal(response.status, 200);
    assert.ok(response.body.some((hike) => hike.id === created.id));
  });

  // Verifies a hiker does not see the hikes of another hiker.
  void it("does not list the hikes of another hiker", async () => {
    await request("POST", "/hikes", ada, validHike({ destination: "Pian del Re" }));

    const response = await request("GET", "/me/hikes", grace);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, []);
  });

  // Verifies the API requires a login.
  void it("answers 401 NOT_AUTHENTICATED without a login", async () => {
    assertError(await request("GET", "/me/hikes"), 401, "NOT_AUTHENTICATED");
  });

  // Verifies staff cannot use the API.
  void it("answers 403 FORBIDDEN_ROLE to staff", async () => {
    assertError(await request("GET", "/me/hikes", giulia), 403, "FORBIDDEN_ROLE");
  });
});

void describe("GET /api/v1/staff/hikes/active end-to-end", () => {
  // Inserts a hike directly in the database, because the API refuses a departure in the past, and returns its id.
  async function insertHike(hiker, departureAt, expectedReturnAt) {
    const { rows: [hike] } = await pool.query(
      `INSERT INTO hike (hiker_id, destination, route, passage_points, departure_at, expected_return_at, party_size)
       VALUES ($1, 'Monviso summit', 'Via the Chiaretto lake', ARRAY['Chiaretto lake'], $2, $3, 3) RETURNING id`,
      [hiker.id, departureAt, expectedReturnAt],
    );
    return hike.id;
  }

  async function activeHikes(user) {
    const response = await request("GET", "/staff/hikes/active", user);
    assert.equal(response.status, 200);
    return response.body;
  }

  // Verifies both staff roles see an active hike with the name and phone of the hiker, and no other personal data.
  void it("answers 200 with the active hikes to employees and wardens", async () => {
    await pool.query("UPDATE app_user SET phone = '3331234567', notes = 'Asthma' WHERE id = $1", [ada.id]);
    const departureAt = inHours(-2);
    const expectedReturnAt = inHours(4);
    const id = await insertHike(ada, departureAt, expectedReturnAt);

    for (const user of [giulia, marco]) {
      assert.deepEqual((await activeHikes(user)).find((hike) => hike.id === id), {
        id,
        destination: "Monviso summit",
        route: "Via the Chiaretto lake",
        passagePoints: ["Chiaretto lake"],
        departureAt,
        expectedReturnAt,
        overdue: false,
        missing: false,
        partySize: 3,
        hiker: { id: ada.id, firstName: "Ada", lastName: "Lovelace", phone: "3331234567" },
      });
    }
  });

  // Verifies a hike registered by a hiker appears only when it starts, and leaves the list when it is completed.
  void it("lists a registered hike from its departure until it is completed", async () => {
    const { status, body: { id } } = await request("POST", "/hikes", ada, validHike());
    assert.equal(status, 201);
    const isListed = async () => (await activeHikes(giulia)).some((hike) => hike.id === id);

    assert.equal(await isListed(), false);

    // The departure time is moved to the past instead of waiting for it.
    await pool.query("UPDATE hike SET departure_at = now() - interval '1 hour' WHERE id = $1", [id]);
    assert.equal(await isListed(), true);

    await pool.query("UPDATE hike SET completed_at = now() WHERE id = $1", [id]);
    assert.equal(await isListed(), false);
  });

  // Verifies the late hikes are flagged and come first, so staff notice who has not come back.
  void it("lists the missing and overdue hikes first with their flags", async () => {
    const onTime = await insertHike(ada, inHours(-8), inHours(3));
    const overdue = await insertHike(grace, inHours(-8), inHours(-1));
    const missing = await insertHike(ada, inHours(-8), inHours(-3));
    const inserted = [onTime, overdue, missing];

    const hikes = (await activeHikes(giulia)).filter((hike) => inserted.includes(hike.id));

    assert.deepEqual(hikes.map((hike) => ({ id: hike.id, overdue: hike.overdue, missing: hike.missing })), [
      { id: missing, overdue: true, missing: true },
      { id: overdue, overdue: true, missing: false },
      { id: onTime, overdue: false, missing: false },
    ]);
  });

  // Verifies the API requires a login.
  void it("answers 401 NOT_AUTHENTICATED without a login", async () => {
    assertError(await request("GET", "/staff/hikes/active"), 401, "NOT_AUTHENTICATED");
  });

  // Verifies hikers cannot see the active hikes.
  void it("answers 403 FORBIDDEN_ROLE to a hiker", async () => {
    assertError(await request("GET", "/staff/hikes/active", ada), 403, "FORBIDDEN_ROLE");
  });

  // Verifies staff with a temporary password must change it before using the API.
  void it("answers 403 PASSWORD_CHANGE_REQUIRED to staff with a temporary password", async () => {
    const newEmployee = await createUser("employee", "Sara", "Verdi");
    await pool.query("UPDATE app_user SET must_change_password = true WHERE id = $1", [newEmployee.id]);

    assertError(await request("GET", "/staff/hikes/active", newEmployee), 403, "PASSWORD_CHANGE_REQUIRED");
  });
});

void describe("POST /api/v1/hikes/:id/complete end-to-end", () => {
  // Verifies a hiker completes an active hike, sees status "completed" in /me/hikes, and cannot complete it again.
  void it("completes an active hike and refuses a second completion with 409", async () => {
    const { rows: [inserted] } = await pool.query(
      `INSERT INTO hike (hiker_id, destination, route, passage_points, departure_at, expected_return_at)
       VALUES ($1, 'Monviso active', 'Via Chiaretto', '{}', $2::timestamptz, $3::timestamptz)
       RETURNING id`,
      [ada.id, inHours(-2), inHours(3)],
    );

    const completeRes = await request("POST", `/hikes/${inserted.id}/complete`, ada);

    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.body.id, inserted.id);
    assert.equal(completeRes.body.status, "completed");
    assert.equal(completeRes.body.overdue, false);
    assert.ok(completeRes.body.completedAt);

    const listRes = await request("GET", "/me/hikes", ada);
    const listed = listRes.body.find((h) => h.id === inserted.id);
    assert.equal(listed.status, "completed");
    assert.equal(listed.completedAt, completeRes.body.completedAt);

    // Completing again is refused with 409 HIKE_ALREADY_COMPLETED
    assertError(await request("POST", `/hikes/${inserted.id}/complete`, ada), 409, "HIKE_ALREADY_COMPLETED");
  });

  // Verifies completing a planned hike before departure cancels it and frees the time slot for another hike.
  void it("cancels a planned hike before departure and allows registering another hike in that slot", async () => {
    const window = nextWindow();
    const created = (await request("POST", "/hikes", ada, validHike(window))).body;
    assert.equal(created.status, "planned");

    const cancelRes = await request("POST", `/hikes/${created.id}/complete`, ada);
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.status, "cancelled");
    assert.equal(cancelRes.body.overdue, false);

    // Rebooking the same time window succeeds because the previous hike was cancelled
    const rebooked = await request("POST", "/hikes", ada, validHike({ destination: "Replacement hike", ...window }));
    assert.equal(rebooked.status, 201);
  });

  // Verifies access control and validation errors end-to-end.
  void it("enforces authentication, hiker role, ownership, and valid hike id", async () => {
    const created = (await request("POST", "/hikes", ada, validHike({ destination: "Ada's hike" }))).body;

    assertError(await request("POST", `/hikes/${created.id}/complete`), 401, "NOT_AUTHENTICATED");
    assertError(await request("POST", `/hikes/${created.id}/complete`, giulia), 403, "FORBIDDEN_ROLE");
    assertError(await request("POST", `/hikes/${created.id}/complete`, grace), 404, "HIKE_NOT_FOUND");
    assertError(await request("POST", "/hikes/invalid-id/complete", ada), 400, "INVALID_INPUT");
  });

  // Verifies completing a hike with party members preserves partySize and partyMembers in the response.
  void it("preserves party members when completing a hike", async () => {
    const created = (
      await request("POST", "/hikes", ada, validHike({
        destination: "Monviso with party",
        partySize: 2,
        partyMembers: [{ firstName: "Marco", lastName: "Neri", phone: "3337654321" }],
      }))
    ).body;

    await pool.query(
      "UPDATE hike SET departure_at = $1::timestamptz WHERE id = $2",
      [inHours(-2), created.id],
    );

    const completeRes = await request("POST", `/hikes/${created.id}/complete`, ada);

    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.body.status, "completed");
    assert.equal(completeRes.body.partySize, 2);
    assert.deepEqual(completeRes.body.partyMembers, [
      {
        id: completeRes.body.partyMembers[0].id,
        firstName: "Marco",
        lastName: "Neri",
        phone: "3337654321",
      },
    ]);
  });
});
