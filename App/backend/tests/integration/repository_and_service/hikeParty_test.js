import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import pool from "../../../src/database/connection.js";
import hikeRepository from "../../../src/database/hike.repository.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnprocessableEntityError,
} from "../../../src/errors/ErrorClass.js";
import hikeService from "../../../src/services/hike.service.js";
import { purgeTestUsers } from "../../helpers/testData.js";

const TEST_EMAIL_PATTERN = "hike-party-integration-%";
const HOUR = 60 * 60 * 1000;
const MAX_PG_INT = 2147483647;
let ada;
let grace;
let nextStart = 24;

const marco = { firstName: "Marco", lastName: "Neri", phone: "3337654321" };
const elena = { firstName: "Elena", lastName: "Bianchi", phone: null };
const luca = { firstName: "Luca", lastName: "Verdi", phone: "0111234567" };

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
  await purgeTestUsers(TEST_EMAIL_PATTERN);
}

async function createHiker(firstName, lastName) {
  const email = `hike-party-integration-${randomUUID()}@example.com`;
  const { rows: [user] } = await pool.query(
    "INSERT INTO app_user (email, password_hash, salt, first_name, last_name, role) VALUES ($1, $2, $3, $4, $5, 'hiker') RETURNING id",
    [email, "not-a-real-password-hash", "not-a-real-salt", firstName, lastName],
  );
  return { id: user.id };
}

const hikeBody = (overrides = {}) => ({
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  ...nextWindow(),
  ...overrides,
});

// Inserts a hike directly, so its departure can be in the past and it can be completed.
async function insertHike(hikerId, { departureInHours, completedInHours = null, partySize = 3 }) {
  const { rows: [hike] } = await pool.query(
    `INSERT INTO hike (hiker_id, destination, route, departure_at, expected_return_at, completed_at, party_size)
     VALUES ($1, 'Monviso summit', 'Via the Chiaretto lake', $2, $3, $4, $5) RETURNING id`,
    [hikerId, inHours(departureInHours), inHours(departureInHours + 6), completedInHours === null ? null : inHours(completedInHours), partySize],
  );
  await pool.query(
    "INSERT INTO hike_party_member (hike_id, first_name, last_name, phone) VALUES ($1, 'Marco', 'Neri', '3337654321')",
    [hike.id],
  );
  return hike.id;
}

// The party of a hike as stored: its size and its members in insertion order.
async function storedParty(hikeId) {
  const { rows: [hike] } = await pool.query("SELECT party_size FROM hike WHERE id = $1", [hikeId]);
  const { rows: members } = await pool.query(
    "SELECT id, first_name, last_name, phone FROM hike_party_member WHERE hike_id = $1 ORDER BY id",
    [hikeId],
  );
  return {
    partySize: hike.party_size,
    partyMembers: members.map((row) => ({ id: row.id, firstName: row.first_name, lastName: row.last_name, phone: row.phone })),
  };
}

const partyOf = ({ partySize, partyMembers }) => ({ partySize, partyMembers });
const withoutIds = (members) => members.map(({ id, ...member }) => member);

const hikeCount = async (hikerId) =>
  Number((await pool.query("SELECT count(*) FROM hike WHERE hiker_id = $1", [hikerId])).rows[0].count);

const memberCount = async (hikerId) =>
  Number((await pool.query(
    "SELECT count(*) FROM hike_party_member m JOIN hike h ON h.id = m.hike_id WHERE h.hiker_id = $1",
    [hikerId],
  )).rows[0].count);

async function assertRejected(promise, ErrorType, statusCode, code) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof ErrorType, `unexpected error: ${error?.code ?? error}`);
    assert.equal(error.statusCode, statusCode);
    assert.equal(error.code, code);
    return true;
  });
}

// Waits until a backend of the pool is blocked by the given process id.
async function waitUntilBlockedBy(pid) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const { rows } = await pool.query(
      "SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))",
      [pid],
    );
    if (rows[0].waiting > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail("the party update never waited for the lock");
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

void describe("hike party registration integration", () => {
  // Uses PostgreSQL to verify the party size and the trimmed members are stored with the hike and returned as stored.
  void it("stores the party with the hike and returns it as stored", async () => {
    const hike = await hikeService.registerHike(ada.id, hikeBody({
      partySize: 4,
      partyMembers: [{ firstName: " Marco ", lastName: " Neri", phone: " 3337654321 " }, { ...elena, phone: "" }, luca],
    }));

    assert.deepEqual(partyOf(hike), await storedParty(hike.id));
    assert.equal(hike.partySize, 4);
    assert.deepEqual(withoutIds(hike.partyMembers), [marco, elena, luca]);
  });

  // Uses PostgreSQL to verify a hike without any information about the party stores no size and no members.
  void it("stores a hike without party information", async () => {
    const hike = await hikeService.registerHike(ada.id, hikeBody({ partyMembers: [] }));

    assert.deepEqual(partyOf(hike), { partySize: null, partyMembers: [] });
    assert.deepEqual(await storedParty(hike.id), { partySize: null, partyMembers: [] });
  });

  // Uses PostgreSQL to verify the details of only some members are stored with the full party size.
  void it("stores partial details of the party", async () => {
    const hike = await hikeService.registerHike(ada.id, hikeBody({ partySize: 6, partyMembers: [marco] }));

    assert.deepEqual(await storedParty(hike.id), { partySize: 6, partyMembers: [{ id: hike.partyMembers[0].id, ...marco }] });
  });

  // Uses PostgreSQL to verify names with accents and apostrophes and names of 100 characters are stored unchanged.
  void it("stores names with accents and names of 100 characters", async () => {
    const members = [
      { firstName: "Zoë", lastName: "D'Angelo", phone: null },
      { firstName: "è".repeat(100), lastName: "a".repeat(100), phone: null },
    ];

    const hike = await hikeService.registerHike(ada.id, hikeBody({ partySize: 3, partyMembers: members }));

    assert.deepEqual(withoutIds((await storedParty(hike.id)).partyMembers), members);
  });

  // Uses PostgreSQL to verify a party with too many members is refused and nothing is stored.
  void it("stores nothing when the party has too many members", async () => {
    const hikesBefore = await hikeCount(grace.id);
    const membersBefore = await memberCount(grace.id);

    await assertRejected(
      hikeService.registerHike(grace.id, hikeBody({ partySize: 2, partyMembers: [marco, elena] })),
      BadRequestError,
      400,
      "INVALID_INPUT",
    );
    assert.equal(await hikeCount(grace.id), hikesBefore);
    assert.equal(await memberCount(grace.id), membersBefore);
  });

  // Uses PostgreSQL to verify an overlapping hike with a party is refused and none of its members is stored.
  void it("stores no members when the hike overlaps another one", async () => {
    const first = nextWindow();
    await hikeService.registerHike(grace.id, hikeBody(first));
    const membersBefore = await memberCount(grace.id);

    await assertRejected(
      hikeService.registerHike(grace.id, hikeBody({ ...first, partySize: 3, partyMembers: [marco, elena] })),
      ConflictError,
      409,
      "OVERLAPPING_HIKE",
    );
    assert.equal(await memberCount(grace.id), membersBefore);
  });

  // Uses PostgreSQL to verify a hike in the past with a party is refused and none of its members is stored.
  void it("stores no members when the departure is in the past", async () => {
    const hikesBefore = await hikeCount(grace.id);
    const membersBefore = await memberCount(grace.id);

    await assertRejected(
      hikeService.registerHike(grace.id, hikeBody({ departureAt: inHours(-30), expectedReturnAt: inHours(-25), partySize: 2, partyMembers: [marco] })),
      UnprocessableEntityError,
      422,
      "DEPARTURE_IN_PAST",
    );
    assert.equal(await hikeCount(grace.id), hikesBefore);
    assert.equal(await memberCount(grace.id), membersBefore);
  });

  // Uses PostgreSQL to verify a member refused by the database rolls back the hike and the members saved before it.
  void it("rolls back the hike when a member cannot be stored", async () => {
    const hikesBefore = await hikeCount(grace.id);
    const membersBefore = await memberCount(grace.id);

    await assert.rejects(hikeRepository.createHike({
      hikerId: grace.id,
      destination: "Monviso summit",
      route: "Via the Chiaretto lake",
      passagePoints: [],
      ...nextWindow(),
      partySize: 3,
      partyMembers: [marco, { firstName: "Elena", lastName: "   ", phone: null }],
    }));
    assert.equal(await hikeCount(grace.id), hikesBefore);
    assert.equal(await memberCount(grace.id), membersBefore);
  });
});

void describe("hike party listing integration", () => {
  // Uses PostgreSQL to verify each listed hike has its own members in the order they were sent, and the others none.
  void it("lists each hike with its own members in order", async () => {
    const hiker = await createHiker("Mary", "Somerville");
    const withParty = await hikeService.registerHike(hiker.id, hikeBody({ partySize: 4, partyMembers: [luca, marco, elena] }));
    const otherParty = await hikeService.registerHike(hiker.id, hikeBody({ partySize: 2, partyMembers: [elena] }));
    const withoutParty = await hikeService.registerHike(hiker.id, hikeBody());

    const hikes = await hikeService.getMyHikes(hiker.id);

    assert.deepEqual(hikes.map((hike) => [hike.id, partyOf(hike)]), [
      [withoutParty.id, { partySize: null, partyMembers: [] }],
      [otherParty.id, partyOf(otherParty)],
      [withParty.id, partyOf(withParty)],
    ]);
    assert.deepEqual(withoutIds(hikes[2].partyMembers), [luca, marco, elena]);
  });

  // Uses PostgreSQL to verify a hiker without hikes gets an empty list.
  void it("lists no hikes for a hiker without hikes", async () => {
    const hiker = await createHiker("Emmy", "Noether");

    assert.deepEqual(await hikeService.getMyHikes(hiker.id), []);
  });
});

void describe("hike party update integration", () => {
  // Uses PostgreSQL to verify the party is replaced, the old members are deleted and the hike is returned as stored.
  void it("replaces the party before departure", async () => {
    const hike = await hikeService.registerHike(ada.id, hikeBody({ partySize: 3, partyMembers: [marco, elena] }));

    const updated = await hikeService.updateHikeParty(ada.id, String(hike.id), {
      partySize: 5,
      partyMembers: [{ ...luca, firstName: "  Luca " }, marco],
    });

    assert.deepEqual(partyOf(updated), await storedParty(hike.id));
    assert.equal(updated.partySize, 5);
    assert.deepEqual(withoutIds(updated.partyMembers), [luca, marco]);
    assert.equal(updated.id, hike.id);
    assert.equal(updated.destination, hike.destination);
    assert.equal(updated.departureAt, hike.departureAt);
  });

  // Uses PostgreSQL to verify a party can be added to a hike registered without one.
  void it("adds a party to a hike registered without one", async () => {
    const hike = await hikeService.registerHike(ada.id, hikeBody());

    await hikeService.updateHikeParty(ada.id, String(hike.id), { partySize: 2, partyMembers: [marco] });

    assert.deepEqual(withoutIds((await storedParty(hike.id)).partyMembers), [marco]);
  });

  // Uses PostgreSQL to verify the body is the whole party: a size alone removes the stored members.
  void it("removes the members when only the size is sent", async () => {
    const hike = await hikeService.registerHike(ada.id, hikeBody({ partySize: 3, partyMembers: [marco, elena] }));

    const updated = await hikeService.updateHikeParty(ada.id, String(hike.id), { partySize: 4 });

    assert.deepEqual(partyOf(updated), { partySize: 4, partyMembers: [] });
    assert.deepEqual(await storedParty(hike.id), { partySize: 4, partyMembers: [] });
  });

  // Uses PostgreSQL to verify an empty body clears the party size and the members.
  void it("clears the party with an empty body", async () => {
    const hike = await hikeService.registerHike(ada.id, hikeBody({ partySize: 3, partyMembers: [marco] }));

    await hikeService.updateHikeParty(ada.id, String(hike.id), {});

    assert.deepEqual(await storedParty(hike.id), { partySize: null, partyMembers: [] });
  });

  // Uses PostgreSQL to verify the party can still be changed a minute before the departure.
  void it("updates the party a minute before departure", async () => {
    const hiker = await createHiker("Lise", "Meitner");
    const hikeId = await insertHike(hiker.id, { departureInHours: 1 / 60 });

    const updated = await hikeService.updateHikeParty(hiker.id, String(hikeId), { partySize: 2, partyMembers: [elena] });

    assert.deepEqual(withoutIds(updated.partyMembers), [elena]);
  });

  // Uses PostgreSQL to verify the party can no longer be changed a minute after the departure.
  void it("refuses the update a minute after departure with 422", async () => {
    const hiker = await createHiker("Chien-Shiung", "Wu");
    const hikeId = await insertHike(hiker.id, { departureInHours: -1 / 60 });
    const before = await storedParty(hikeId);

    await assertRejected(
      hikeService.updateHikeParty(hiker.id, String(hikeId), { partySize: 2, partyMembers: [elena] }),
      UnprocessableEntityError,
      422,
      "DEPARTURE_IN_PAST",
    );
    assert.deepEqual(await storedParty(hikeId), before);
  });

  // Uses PostgreSQL to verify the hike of another hiker is answered as not found and its party is not changed.
  void it("refuses the hike of another hiker with 404", async () => {
    const hike = await hikeService.registerHike(ada.id, hikeBody({ partySize: 3, partyMembers: [marco] }));
    const before = await storedParty(hike.id);

    await assertRejected(
      hikeService.updateHikeParty(grace.id, String(hike.id), { partySize: 2, partyMembers: [elena] }),
      NotFoundError,
      404,
      "HIKE_NOT_FOUND",
    );
    assert.deepEqual(await storedParty(hike.id), before);
  });

  // Uses PostgreSQL to verify a hike id that does not exist is answered with 404.
  void it("refuses a hike that does not exist with 404", async () => {
    await assertRejected(
      hikeService.updateHikeParty(ada.id, String(MAX_PG_INT), { partySize: 2 }),
      NotFoundError,
      404,
      "HIKE_NOT_FOUND",
    );
  });

  // Uses PostgreSQL to verify a hike that has already started is refused with 422 and its party is not changed.
  void it("refuses a hike that has started with 422", async () => {
    const hikeId = await insertHike(grace.id, { departureInHours: -48 });
    const before = await storedParty(hikeId);

    await assertRejected(
      hikeService.updateHikeParty(grace.id, String(hikeId), { partySize: 2, partyMembers: [elena] }),
      UnprocessableEntityError,
      422,
      "DEPARTURE_IN_PAST",
    );
    assert.deepEqual(await storedParty(hikeId), before);
  });

  // Uses PostgreSQL to verify a cancelled hike, completed before its departure, is refused with 409 and not changed.
  void it("refuses a cancelled hike with 409", async () => {
    const hiker = await createHiker("Rosalind", "Franklin");
    const hikeId = await insertHike(hiker.id, { departureInHours: 10, completedInHours: -1 });
    const before = await storedParty(hikeId);

    await assertRejected(
      hikeService.updateHikeParty(hiker.id, String(hikeId), { partySize: 2, partyMembers: [elena] }),
      ConflictError,
      409,
      "HIKE_ALREADY_COMPLETED",
    );
    assert.deepEqual(await storedParty(hikeId), before);
  });

  // Uses PostgreSQL to verify a completed hike is refused with 409 and not changed.
  void it("refuses a completed hike with 409", async () => {
    const hikeId = await insertHike(grace.id, { departureInHours: -80, completedInHours: -75 });
    const before = await storedParty(hikeId);

    await assertRejected(
      hikeService.updateHikeParty(grace.id, String(hikeId), {}),
      ConflictError,
      409,
      "HIKE_ALREADY_COMPLETED",
    );
    assert.deepEqual(await storedParty(hikeId), before);
  });

  // Uses PostgreSQL to verify an invalid party is refused and the stored party is not changed.
  void it("keeps the party when the new one is invalid", async () => {
    const hike = await hikeService.registerHike(ada.id, hikeBody({ partySize: 3, partyMembers: [marco] }));
    const before = await storedParty(hike.id);

    await assertRejected(
      hikeService.updateHikeParty(ada.id, String(hike.id), { partySize: 2, partyMembers: [elena, luca] }),
      BadRequestError,
      400,
      "INVALID_INPUT",
    );
    assert.deepEqual(await storedParty(hike.id), before);
  });

  // Uses PostgreSQL to verify a member refused by the database rolls back the new size and keeps the old members.
  void it("keeps the old party when a new member cannot be stored", async () => {
    const hike = await hikeService.registerHike(ada.id, hikeBody({ partySize: 3, partyMembers: [marco] }));
    const before = await storedParty(hike.id);

    await assert.rejects(hikeRepository.updateHikeParty({
      hikeId: hike.id,
      hikerId: ada.id,
      partySize: 5,
      partyMembers: [elena, { firstName: "Luca", lastName: "Verdi", phone: "01234567890" }],
    }));
    assert.deepEqual(await storedParty(hike.id), before);
  });

  // Uses PostgreSQL to verify a party update waiting for a completion that commits first is refused and changes nothing.
  void it("refuses the update when the hike is completed while it waits", async () => {
    const hike = await hikeService.registerHike(ada.id, hikeBody({ partySize: 3, partyMembers: [marco] }));
    const before = await storedParty(hike.id);
    const completion = await pool.connect();
    let update;
    try {
      await completion.query("BEGIN");
      await completion.query("UPDATE hike SET completed_at = now() WHERE id = $1", [hike.id]);
      const { rows: [{ pid }] } = await completion.query("SELECT pg_backend_pid() AS pid");

      update = hikeService.updateHikeParty(ada.id, String(hike.id), { partySize: 2, partyMembers: [elena] });
      await waitUntilBlockedBy(pid);
      await completion.query("COMMIT");
    } catch (error) {
      await completion.query("ROLLBACK");
      throw error;
    } finally {
      completion.release();
    }

    await assertRejected(update, ConflictError, 409, "HIKE_ALREADY_COMPLETED");
    assert.deepEqual(await storedParty(hike.id), before);
  });

  // Uses PostgreSQL to verify two updates sent at the same time leave one whole party, not a mix of both.
  void it("keeps one whole party when two updates run at the same time", async () => {
    const hike = await hikeService.registerHike(ada.id, hikeBody({ partySize: 3, partyMembers: [marco] }));
    const first = { partySize: 3, partyMembers: [marco, elena] };
    const second = { partySize: 5, partyMembers: [luca] };

    const results = await Promise.all([
      hikeService.updateHikeParty(ada.id, String(hike.id), first),
      hikeService.updateHikeParty(ada.id, String(hike.id), second),
    ]);

    const stored = await storedParty(hike.id);
    const storedWithoutIds = { partySize: stored.partySize, partyMembers: withoutIds(stored.partyMembers) };
    assert.ok([first, second].some((party) => isDeepStrictEqual(party, storedWithoutIds)), `mixed party stored: ${JSON.stringify(stored)}`);
    assert.ok(results.some((result) => isDeepStrictEqual(partyOf(result), stored)));
  });
});
