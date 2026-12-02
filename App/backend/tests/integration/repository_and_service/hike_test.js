import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import pool from "../../../src/database/connection.js";
import { UnprocessableEntityError } from "../../../src/errors/ErrorClass.js";
import hikeService from "../../../src/services/hike.service.js";
import { purgeTestUsers } from "../../helpers/testData.js";

const TEST_EMAIL_PATTERN = "hike-integration-%";
const PREDEFINED_PREFIX = "HikeIntegration";
const HOUR = 60 * 60 * 1000;
let ada;
let grace;

const inHours = (hours) => new Date(Date.now() + hours * HOUR).toISOString();

async function purgeTestData() {
  await pool.query(
    "DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)",
    [TEST_EMAIL_PATTERN],
  );
  await pool.query("DELETE FROM predefined_hike WHERE destination LIKE $1", [`${PREDEFINED_PREFIX}%`]);
  await purgeTestUsers(TEST_EMAIL_PATTERN);
}

async function createHiker(firstName, lastName) {
  const email = `hike-integration-${randomUUID()}@example.com`;
  const { rows: [user] } = await pool.query(
    "INSERT INTO app_user (email, password_hash, salt, first_name, last_name, role) VALUES ($1, $2, $3, $4, $5, 'hiker') RETURNING id",
    [email, "not-a-real-password-hash", "not-a-real-salt", firstName, lastName],
  );
  return { id: user.id };
}

const hikeBody = (overrides = {}) => ({
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: inHours(24),
  expectedReturnAt: inHours(32),
  ...overrides,
});

const storedHikes = async (hikerId) =>
  (await pool.query("SELECT * FROM hike WHERE hiker_id = $1 ORDER BY id", [hikerId])).rows;

async function assertRejected(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof UnprocessableEntityError, `unexpected error: ${error?.code ?? error}`);
    assert.equal(error.statusCode, 422);
    assert.equal(error.code, code);
    return true;
  });
}

before(async () => {
  await purgeTestData();
  ada = await createHiker("Ada", "Lovelace");
  grace = await createHiker("Grace", "Hopper");
});

after(async () => {
  try {
    await purgeTestData();
  } finally {
    await pool.end();
  }
});

void describe("hike repository and service integration", () => {
  // Uses PostgreSQL to verify a valid hike is stored for the hiker and returned as stored.
  void it("stores the hike for the hiker and returns it", async () => {
    const body = hikeBody({ destination: "  Monviso summit  " });

    const result = await hikeService.registerHike(ada.id, body);
    const [stored] = await storedHikes(ada.id);

    assert.deepEqual(result, {
      id: stored.id,
      destination: "Monviso summit",
      route: "Via the Chiaretto lake",
      passagePoints: ["Chiaretto lake", "Viso Mozzo"],
      departureAt: body.departureAt,
      expectedReturnAt: body.expectedReturnAt,
      createdAt: stored.created_at.toISOString(),
    });
    assert.equal(stored.destination, "Monviso summit");
    assert.deepEqual(stored.passage_points, ["Chiaretto lake", "Viso Mozzo"]);
  });

  // Uses PostgreSQL to verify a departure more than 24 hours ago is refused and nothing is stored.
  void it("refuses a departure more than 24 hours ago", async () => {
    const before = await storedHikes(grace.id);

    await assertRejected(
      hikeService.registerHike(grace.id, hikeBody({ departureAt: inHours(-30), expectedReturnAt: inHours(2) })),
      "DEPARTURE_TOO_OLD",
    );
    assert.deepEqual(await storedHikes(grace.id), before);
  });

  // Uses PostgreSQL to verify a return that is already past is refused and nothing is stored.
  void it("refuses a return in the past", async () => {
    const before = await storedHikes(grace.id);

    await assertRejected(
      hikeService.registerHike(grace.id, hikeBody({ departureAt: inHours(-3), expectedReturnAt: inHours(-1) })),
      "RETURN_IN_PAST",
    );
    assert.deepEqual(await storedHikes(grace.id), before);
  });

  // Uses PostgreSQL to verify a hiker sees their own hikes and not those of another hiker.
  void it("lists only the hiker's own hikes", async () => {
    const own = await hikeService.registerHike(grace.id, hikeBody({ destination: "Own hike" }));
    const other = await hikeService.registerHike(ada.id, hikeBody({ destination: "Other hike" }));

    const ids = (await hikeService.getMyHikes(grace.id)).map((hike) => hike.id);

    assert.ok(ids.includes(own.id));
    assert.ok(!ids.includes(other.id));
  });

  // Uses PostgreSQL to verify the hikes are listed latest departure first.
  void it("lists the hikes latest departure first", async () => {
    const early = await hikeService.registerHike(grace.id, hikeBody({ destination: "Early", departureAt: inHours(10), expectedReturnAt: inHours(12) }));
    const late = await hikeService.registerHike(grace.id, hikeBody({ destination: "Late", departureAt: inHours(40), expectedReturnAt: inHours(42) }));

    const ids = (await hikeService.getMyHikes(grace.id)).map((hike) => hike.id);

    assert.ok(ids.indexOf(late.id) < ids.indexOf(early.id));
  });

  // Uses PostgreSQL to verify the predefined hikes are returned ordered by destination.
  void it("lists the predefined hikes ordered by destination", async () => {
    await pool.query(
      "INSERT INTO predefined_hike (destination, route, passage_points) VALUES ($1, 'Route B', '{}'), ($2, 'Route A', ARRAY['Pian del Re'])",
      [`${PREDEFINED_PREFIX} B`, `${PREDEFINED_PREFIX} A`],
    );

    const hikes = (await hikeService.getPredefinedHikes()).filter((hike) => hike.destination.startsWith(PREDEFINED_PREFIX));

    assert.deepEqual(
      hikes.map(({ destination, route, passagePoints }) => ({ destination, route, passagePoints })),
      [
        { destination: `${PREDEFINED_PREFIX} A`, route: "Route A", passagePoints: ["Pian del Re"] },
        { destination: `${PREDEFINED_PREFIX} B`, route: "Route B", passagePoints: [] },
      ],
    );
  });
});
