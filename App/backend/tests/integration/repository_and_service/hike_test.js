import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import pool from "../../../src/database/connection.js";
import { ConflictError, NotFoundError, UnprocessableEntityError } from "../../../src/errors/ErrorClass.js";
import hikeService from "../../../src/services/hike.service.js";
import { purgeTestUsers } from "../../helpers/testData.js";

const TEST_EMAIL_PATTERN = "hike-integration-%";
const PREDEFINED_PREFIX = "HikeIntegration";
const HOUR = 60 * 60 * 1000;
let ada;
let grace;
let nextStart = 24;

const inHours = (hours) => new Date(Date.now() + hours * HOUR).toISOString();

// Returns a new future time window, after all the ones given before, so hikes of the same hiker never overlap by chance.
function nextWindow(length = 4) {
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
  ...nextWindow(),
  ...overrides,
});

const storedHikes = async (hikerId) =>
  (await pool.query("SELECT * FROM hike WHERE hiker_id = $1 ORDER BY id", [hikerId])).rows;

async function assertRejected(promise, ErrorType, statusCode, code) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof ErrorType, `unexpected error: ${error?.code ?? error}`);
    assert.equal(error.statusCode, statusCode);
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
      partySize: null,
      partyMembers: [],
      completedAt: null,
      status: "planned",
      overdue: false,
    });
    assert.equal(stored.destination, "Monviso summit");
    assert.deepEqual(stored.passage_points, ["Chiaretto lake", "Viso Mozzo"]);
  });

  // Uses PostgreSQL to verify a hike that has already started is refused and nothing is stored.
  void it("refuses a departure in the past", async () => {
    const before = await storedHikes(grace.id);

    await assertRejected(
      hikeService.registerHike(grace.id, hikeBody({ departureAt: inHours(-1), expectedReturnAt: inHours(2) })),
      UnprocessableEntityError,
      422,
      "DEPARTURE_IN_PAST",
    );
    assert.deepEqual(await storedHikes(grace.id), before);
  });

  // Uses PostgreSQL to verify a hike that overlaps another hike of the same hiker is refused and nothing is stored.
  void it("refuses a hike that overlaps another hike of the hiker", async () => {
    const first = nextWindow();
    await hikeService.registerHike(grace.id, hikeBody(first));
    const before = await storedHikes(grace.id);

    await assertRejected(
      hikeService.registerHike(grace.id, hikeBody({ departureAt: first.departureAt, expectedReturnAt: inHours(nextStart + 50) })),
      ConflictError,
      409,
      "OVERLAPPING_HIKE",
    );
    assert.deepEqual(await storedHikes(grace.id), before);
  });

  // Uses PostgreSQL to verify a hike that starts when the previous one ends does not overlap it.
  void it("accepts a hike that starts when the previous one ends", async () => {
    const first = nextWindow();
    await hikeService.registerHike(grace.id, hikeBody(first));

    const next = await hikeService.registerHike(
      grace.id,
      hikeBody({ departureAt: first.expectedReturnAt, expectedReturnAt: inHours(nextStart) }),
    );

    assert.equal(next.departureAt, first.expectedReturnAt);
  });

  // Uses PostgreSQL to verify that two overlapping hikes sent at the same time are not both stored.
  void it("stores only one of two overlapping hikes sent at the same time", async () => {
    const window = nextWindow();
    const before = (await storedHikes(grace.id)).length;

    const results = await Promise.allSettled([
      hikeService.registerHike(grace.id, hikeBody(window)),
      hikeService.registerHike(grace.id, hikeBody(window)),
    ]);

    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(results.find((result) => result.status === "rejected").reason.code, "OVERLAPPING_HIKE");
    assert.equal((await storedHikes(grace.id)).length, before + 1);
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
    const early = await hikeService.registerHike(grace.id, hikeBody({ destination: "Early" }));
    const late = await hikeService.registerHike(grace.id, hikeBody({ destination: "Late" }));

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

  // Uses PostgreSQL to verify a hike completed after departure gets status "completed" and overdue false.
  void it("marks an in-progress overdue hike as completed and clears overdue", async () => {
    const { rows: [inserted] } = await pool.query(
      `INSERT INTO hike (hiker_id, destination, route, passage_points, departure_at, expected_return_at)
       VALUES ($1, 'Overdue summit', 'Via Sud', '{}', $2::timestamptz, $3::timestamptz)
       RETURNING id`,
      [ada.id, inHours(-5), inHours(-1)],
    );

    const beforeList = await hikeService.getMyHikes(ada.id);
    const beforeHike = beforeList.find((h) => h.id === inserted.id);
    assert.equal(beforeHike.status, "in_progress");
    assert.equal(beforeHike.overdue, true);

    const completed = await hikeService.completeHike(ada.id, String(inserted.id));

    assert.equal(completed.id, inserted.id);
    assert.equal(completed.status, "completed");
    assert.equal(completed.overdue, false);
    assert.ok(completed.completedAt);
    assert.ok(new Date(completed.completedAt).getTime() >= new Date(completed.departureAt).getTime());
  });

  // Uses PostgreSQL to verify completing a planned hike before its departure marks it as cancelled.
  void it("marks a planned hike completed before departure as cancelled", async () => {
    const registered = await hikeService.registerHike(ada.id, hikeBody({ destination: "Cancelled hike" }));
    assert.equal(registered.status, "planned");

    const cancelled = await hikeService.completeHike(ada.id, String(registered.id));

    assert.equal(cancelled.id, registered.id);
    assert.equal(cancelled.status, "cancelled");
    assert.equal(cancelled.overdue, false);
    assert.ok(new Date(cancelled.completedAt).getTime() < new Date(cancelled.departureAt).getTime());
  });

  // Uses PostgreSQL to verify a hike can be completed only once and preserves the first completedAt.
  void it("refuses completing an already completed or cancelled hike with 409 HIKE_ALREADY_COMPLETED", async () => {
    const registered = await hikeService.registerHike(ada.id, hikeBody({ destination: "Complete once" }));
    const first = await hikeService.completeHike(ada.id, String(registered.id));

    await assertRejected(
      hikeService.completeHike(ada.id, String(registered.id)),
      ConflictError,
      409,
      "HIKE_ALREADY_COMPLETED",
    );

    const [stored] = (await pool.query("SELECT completed_at FROM hike WHERE id = $1", [registered.id])).rows;
    assert.equal(stored.completed_at.toISOString(), first.completedAt);
  });

  // Uses PostgreSQL to verify two concurrent completion calls succeed once and reject the second with 409.
  void it("completes the hike once when two requests arrive at the same time", async () => {
    const registered = await hikeService.registerHike(ada.id, hikeBody({ destination: "Concurrent complete" }));

    const results = await Promise.allSettled([
      hikeService.completeHike(ada.id, String(registered.id)),
      hikeService.completeHike(ada.id, String(registered.id)),
    ]);

    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const rejected = results.find((r) => r.status === "rejected");
    assert.equal(rejected.reason.statusCode, 409);
    assert.equal(rejected.reason.code, "HIKE_ALREADY_COMPLETED");
  });

  // Uses PostgreSQL to verify a hiker cannot complete another hiker's hike or a non-existent hike.
  void it("refuses completing another hiker's hike or a missing hike with 404 HIKE_NOT_FOUND", async () => {
    const adasHike = await hikeService.registerHike(ada.id, hikeBody({ destination: "Ada private hike" }));

    await assertRejected(
      hikeService.completeHike(grace.id, String(adasHike.id)),
      NotFoundError,
      404,
      "HIKE_NOT_FOUND",
    );
    await assertRejected(
      hikeService.completeHike(ada.id, "99999999"),
      NotFoundError,
      404,
      "HIKE_NOT_FOUND",
    );
  });

  // Uses PostgreSQL to verify MH-20 overlap rules with MH-22:
  // cancelled hikes do not block overlaps; completed hikes count only until completedAt.
  void it("allows rebooking after cancellation and after early completion", async () => {
    // 1) Cancelled hike frees the entire window
    const cancelledWindow = nextWindow();
    const toCancel = await hikeService.registerHike(grace.id, hikeBody(cancelledWindow));
    await hikeService.completeHike(grace.id, String(toCancel.id));

    const rebookedAfterCancel = await hikeService.registerHike(grace.id, hikeBody(cancelledWindow));
    assert.equal(rebookedAfterCancel.departureAt, cancelledWindow.departureAt);

    // 2) Early-completed hike counts only on [departureAt, completedAt)
    const { rows: [earlyRow] } = await pool.query(
      `INSERT INTO hike (hiker_id, destination, route, passage_points, departure_at, expected_return_at)
       VALUES ($1, 'Early finish', 'Via Nord', '{}', $2::timestamptz, $3::timestamptz)
       RETURNING id`,
      [grace.id, inHours(-1), inHours(6)],
    );

    // Before early completion, a hike inside [now, expectedReturnAt) overlaps and is refused
    await assertRejected(
      hikeService.registerHike(
        grace.id,
        hikeBody({ departureAt: inHours(0.1), expectedReturnAt: inHours(3) }),
      ),
      ConflictError,
      409,
      "OVERLAPPING_HIKE",
    );

    // After early completion, the remaining window [completedAt, expectedReturnAt) is freed
    const earlyCompleted = await hikeService.completeHike(grace.id, String(earlyRow.id));
    assert.equal(earlyCompleted.status, "completed");

    const afterEarlyReturn = await hikeService.registerHike(
      grace.id,
      hikeBody({ departureAt: inHours(0.1), expectedReturnAt: inHours(3) }),
    );
    assert.equal(afterEarlyReturn.status, "planned");
  });
});

void describe("active hikes repository and service integration", () => {
  let client;

  // Each test runs in a transaction that is rolled back: now() does not change inside it, so the exact time limits can be checked.
  beforeEach(async () => {
    client = await pool.connect();
    await client.query("BEGIN");
    mock.method(pool, "query", (...args) => client.query(...args));
  });

  afterEach(async () => {
    mock.reset();
    try {
      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
  });

  // Inserts a hike directly in the database, with the times given as intervals from now(), and returns its row.
  async function insertHike({ hikerId = ada.id, departure = "-5 hours", expectedReturn = "3 hours", completed = null, partySize = null } = {}) {
    const { rows: [hike] } = await client.query(
      `INSERT INTO hike (hiker_id, destination, route, passage_points, departure_at, expected_return_at, completed_at, party_size)
       VALUES ($1, 'Monviso summit', 'Via the Chiaretto lake', ARRAY['Chiaretto lake', 'Viso Mozzo'],
               now() + $2::interval, now() + $3::interval, now() + $4::interval, $5)
       RETURNING *`,
      [hikerId, departure, expectedReturn, completed, partySize],
    );
    return hike;
  }

  const findActive = async (id) => (await hikeService.getActiveHikes()).find((hike) => hike.id === id);

  // Uses PostgreSQL to verify an active hike is returned with its hiker and only the documented fields.
  void it("returns an active hike with its hiker", async () => {
    await client.query("UPDATE app_user SET phone = '3331234567', notes = 'Asthma' WHERE id = $1", [ada.id]);
    const stored = await insertHike({ partySize: 3 });

    assert.deepEqual(await findActive(stored.id), {
      id: stored.id,
      destination: "Monviso summit",
      route: "Via the Chiaretto lake",
      passagePoints: ["Chiaretto lake", "Viso Mozzo"],
      departureAt: stored.departure_at.toISOString(),
      expectedReturnAt: stored.expected_return_at.toISOString(),
      overdue: false,
      missing: false,
      partySize: 3,
      hiker: { id: ada.id, firstName: "Ada", lastName: "Lovelace", phone: "3331234567" },
    });
  });

  // Uses PostgreSQL to verify the party size and the phone are null when the hiker did not give them.
  void it("returns partySize and phone null when they are not given", async () => {
    const hike = await findActive((await insertHike()).id);

    assert.equal(hike.partySize, null);
    assert.equal(hike.hiker.phone, null);
  });

  // Uses PostgreSQL to verify a hike is listed from the exact instant of its departure, and not before.
  void it("lists a hike only from its departure time", async () => {
    const starting = await insertHike({ departure: "0 seconds" });
    const notStarted = await insertHike({ hikerId: grace.id, departure: "1 second" });

    assert.ok(await findActive(starting.id));
    assert.equal(await findActive(notStarted.id), undefined);
  });

  // Uses PostgreSQL to verify completed hikes are not listed, even when the expected return time has passed.
  void it("does not list completed hikes", async () => {
    const inTime = await insertHike({ completed: "-1 hour" });
    const late = await insertHike({ hikerId: grace.id, expectedReturn: "-3 hours", completed: "-1 hour" });

    assert.equal(await findActive(inTime.id), undefined);
    assert.equal(await findActive(late.id), undefined);
  });

  // Uses PostgreSQL to verify when a hike becomes overdue and then missing, at the exact limits and one second before them.
  void it("marks a hike as overdue at its expected return and as missing 2 hours later", async () => {
    const cases = [
      { expectedReturn: "1 second", overdue: false, missing: false },
      { expectedReturn: "0 seconds", overdue: true, missing: false },
      { expectedReturn: "-01:59:59", overdue: true, missing: false },
      { expectedReturn: "-2 hours", overdue: true, missing: true },
    ];

    for (const { expectedReturn, overdue, missing } of cases) {
      const hike = await findActive((await insertHike({ expectedReturn })).id);

      assert.ok(hike, `hike with expected return ${expectedReturn} is not listed`);
      assert.deepEqual({ overdue: hike.overdue, missing: hike.missing }, { overdue, missing }, `expected return ${expectedReturn}`);
    }
  });

  // Uses PostgreSQL to verify the hikes of all hikers are listed earliest expected return first, and by id when it is the same.
  void it("lists the hikes of all hikers ordered by expected return and id", async () => {
    const last = await insertHike({ expectedReturn: "5 hours" });
    const sameTimeFirst = await insertHike({ hikerId: grace.id, expectedReturn: "2 hours" });
    const sameTimeSecond = await insertHike({ expectedReturn: "2 hours" });
    const overdue = await insertHike({ hikerId: grace.id, expectedReturn: "-1 hour" });
    // Updating the row moves it after the others in the table, so the order by id cannot come from the insertion order.
    await client.query("UPDATE hike SET route = route WHERE id = $1", [sameTimeFirst.id]);
    const inserted = [last, sameTimeFirst, sameTimeSecond, overdue].map((hike) => hike.id);

    const ids = (await hikeService.getActiveHikes()).map((hike) => hike.id).filter((id) => inserted.includes(id));

    assert.deepEqual(ids, [overdue.id, sameTimeFirst.id, sameTimeSecond.id, last.id]);
  });
});
