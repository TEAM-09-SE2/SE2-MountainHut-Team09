import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import pool from "../../../src/database/connection.js";
import hikeRepository from "../../../src/database/hike.repository.js";

afterEach(() => {
  mock.reset();
});

const hikeRow = {
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passage_points: ["Chiaretto lake", "Viso Mozzo"],
  departure_at: new Date("2099-11-01T06:00:00.000Z"),
  expected_return_at: new Date("2099-11-01T16:00:00.000Z"),
  created_at: new Date("2099-10-31T08:00:00.000Z"),
  party_size: 3,
  completed_at: null,
  status: "planned",
  overdue: false,
};

const mappedHike = (partyMembers) => ({
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2099-11-01T06:00:00.000Z",
  expectedReturnAt: "2099-11-01T16:00:00.000Z",
  createdAt: "2099-10-31T08:00:00.000Z",
  partySize: 3,
  partyMembers,
  completedAt: null,
  status: "planned",
  overdue: false,
});

const marco = { firstName: "Marco", lastName: "Neri", phone: "3337654321" };
const elena = { firstName: "Elena", lastName: "Bianchi", phone: null };

const newHike = {
  hikerId: 4,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2099-11-01T06:00:00.000Z",
  expectedReturnAt: "2099-11-01T16:00:00.000Z",
  partySize: 3,
  partyMembers: [marco, elena],
};

// Mocks a client that answers each statement with the rows given by respond(sql, params).
function mockClient(respond) {
  let nextMemberId = 5;
  const client = {
    release: mock.fn(),
    query: mock.fn(async (sql, params) => {
      if (/INSERT INTO hike_party_member/.test(sql)) {
        const [hikeId, firstName, lastName, phone] = params;
        return { rows: [{ id: nextMemberId++, hike_id: hikeId, first_name: firstName, last_name: lastName, phone }] };
      }
      return { rows: respond(sql, params) ?? [] };
    }),
  };
  mock.method(pool, "connect", async () => client);
  return client;
}

const statements = (client) => client.query.mock.calls.map((call) => call.arguments[0].trim().split(/\s+/)[0]);

const memberInserts = (client) =>
  client.query.mock.calls.filter((call) => /INSERT INTO hike_party_member/.test(call.arguments[0])).map((call) => call.arguments[1]);

void describe("createHike party_unit", () => {
  // Verifies the hike is saved with its party size, then each member in order, all before the commit.
  void it("saves the party size and the members in the hike's transaction", async () => {
    const client = mockClient((sql) => (/^\s*WITH/.test(sql) ? [{ departure_ok: true, no_overlap: true, ...hikeRow }] : []));

    const result = await hikeRepository.createHike(newHike);

    assert.deepEqual(result, {
      departureOk: true,
      noOverlap: true,
      hike: mappedHike([{ id: 5, ...marco }, { id: 6, ...elena }]),
    });
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "WITH", "INSERT", "INSERT", "COMMIT"]);
    assert.equal(client.query.mock.calls[2].arguments[1][6], 3);
    assert.deepEqual(memberInserts(client), [
      [18, "Marco", "Neri", "3337654321"],
      [18, "Elena", "Bianchi", null],
    ]);
    assert.equal(client.release.mock.callCount(), 1);
  });

  // Verifies a hike without party information is saved with a null party size and no member rows.
  void it("saves no members and a null party size by default", async () => {
    const client = mockClient((sql) =>
      (/^\s*WITH/.test(sql) ? [{ departure_ok: true, no_overlap: true, ...hikeRow, party_size: null }] : []),
    );
    const { partySize, partyMembers, ...withoutParty } = newHike;

    const result = await hikeRepository.createHike(withoutParty);

    assert.equal(result.hike.partySize, null);
    assert.deepEqual(result.hike.partyMembers, []);
    assert.equal(client.query.mock.calls[2].arguments[1][6], null);
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "WITH", "COMMIT"]);
  });

  // Verifies no member is saved when the hike is refused by a check.
  void it("saves no members when a check fails", async () => {
    const client = mockClient((sql) => (/^\s*WITH/.test(sql) ? [{ departure_ok: true, no_overlap: false, id: null }] : []));

    assert.deepEqual(await hikeRepository.createHike(newHike), { departureOk: true, noOverlap: false, hike: null });
    assert.deepEqual(memberInserts(client), []);
  });

  // Verifies a member that cannot be saved rolls back the whole hike, releases the client and is passed on.
  void it("rolls back the hike when a member cannot be saved", async () => {
    const failure = new Error("value too long for type character varying(100)");
    const client = {
      release: mock.fn(),
      query: mock.fn(async (sql) => {
        if (/INSERT INTO hike_party_member/.test(sql)) throw failure;
        return { rows: /^\s*WITH/.test(sql) ? [{ departure_ok: true, no_overlap: true, ...hikeRow }] : [] };
      }),
    };
    mock.method(pool, "connect", async () => client);

    await assert.rejects(hikeRepository.createHike(newHike), (error) => error === failure);
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "WITH", "INSERT", "ROLLBACK"]);
    assert.equal(client.release.mock.callCount(), 1);
  });
});

const lockedRow = (overrides = {}) => ({ ...hikeRow, completed_at: null, departure_ok: true, ...overrides });

// Mocks a client for updateHikeParty whose lock statement returns the given rows.
function mockUpdateClient(lockRows) {
  return mockClient((sql) => {
    if (/FOR UPDATE/.test(sql)) return lockRows;
    if (/^\s*UPDATE hike/.test(sql)) return [{ ...hikeRow, party_size: 4 }];
    return [];
  });
}

const partyUpdate = { hikeId: 18, hikerId: 4, partySize: 4, partyMembers: [marco, elena] };

void describe("updateHikeParty_unit", () => {
  // Verifies the hiker's hike is locked, its size updated, its members replaced in order and the hike returned.
  void it("locks the hike, replaces the party and returns the hike", async () => {
    const client = mockUpdateClient([lockedRow()]);

    const result = await hikeRepository.updateHikeParty(partyUpdate);

    assert.deepEqual(result, {
      found: true,
      notCompleted: true,
      departureOk: true,
      hike: { ...mappedHike([{ id: 5, ...marco }, { id: 6, ...elena }]), partySize: 4 },
    });
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "UPDATE", "DELETE", "INSERT", "INSERT", "COMMIT"]);
    assert.match(client.query.mock.calls[1].arguments[0], /FOR UPDATE/);
    assert.deepEqual(client.query.mock.calls[1].arguments[1], [18, 4]);
    assert.deepEqual(client.query.mock.calls[2].arguments[1], [4, 18]);
    assert.deepEqual(client.query.mock.calls[3].arguments[1], [18]);
    assert.deepEqual(memberInserts(client), [
      [18, "Marco", "Neri", "3337654321"],
      [18, "Elena", "Bianchi", null],
    ]);
    assert.equal(client.release.mock.callCount(), 1);
  });

  // Verifies an empty party clears the size and deletes the members without inserting any.
  void it("clears the party when no size and no members are given", async () => {
    const client = mockUpdateClient([lockedRow()]);

    const result = await hikeRepository.updateHikeParty({ hikeId: 18, hikerId: 4 });

    assert.deepEqual(result.hike.partyMembers, []);
    assert.deepEqual(client.query.mock.calls[2].arguments[1], [null, 18]);
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "UPDATE", "DELETE", "COMMIT"]);
  });

  // Verifies a hike that is not the hiker's is reported as not found and nothing is changed.
  void it("rolls back and reports a hike that is not found", async () => {
    const client = mockUpdateClient([]);

    assert.deepEqual(await hikeRepository.updateHikeParty(partyUpdate), {
      found: false,
      notCompleted: false,
      departureOk: false,
      hike: null,
    });
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "ROLLBACK"]);
    assert.equal(client.release.mock.callCount(), 1);
  });

  // Verifies a completed hike is reported and nothing is changed, also when it has already started.
  void it("rolls back and reports a completed hike", async () => {
    const client = mockUpdateClient([lockedRow({ completed_at: new Date("2099-11-01T15:00:00.000Z"), departure_ok: false })]);

    assert.deepEqual(await hikeRepository.updateHikeParty(partyUpdate), {
      found: true,
      notCompleted: false,
      departureOk: false,
      hike: null,
    });
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "ROLLBACK"]);
  });

  // Verifies a hike that has already started is reported and nothing is changed.
  void it("rolls back and reports a hike that has started", async () => {
    const client = mockUpdateClient([lockedRow({ departure_ok: false })]);

    assert.deepEqual(await hikeRepository.updateHikeParty(partyUpdate), {
      found: true,
      notCompleted: true,
      departureOk: false,
      hike: null,
    });
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "ROLLBACK"]);
  });

  // Verifies a database error rolls the transaction back, releases the client and is passed on.
  void it("rolls back and releases the client on a database error", async () => {
    const failure = new Error("database unavailable");
    const client = {
      release: mock.fn(),
      query: mock.fn(async (sql) => {
        if (/^\s*DELETE/.test(sql)) throw failure;
        if (/FOR UPDATE/.test(sql)) return { rows: [lockedRow()] };
        return { rows: [hikeRow] };
      }),
    };
    mock.method(pool, "connect", async () => client);

    await assert.rejects(hikeRepository.updateHikeParty(partyUpdate), (error) => error === failure);
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "UPDATE", "DELETE", "ROLLBACK"]);
    assert.equal(client.release.mock.callCount(), 1);
  });
});

void describe("findHikesByHikerId party_unit", () => {
  // Verifies the members of all the hikes are read in one query and each hike gets only its own, in order.
  void it("returns each hike with its own members", async () => {
    const otherRow = { ...hikeRow, id: 17, party_size: null };
    const queryMock = mock.method(pool, "query", async (sql) => {
      if (/FROM hike_party_member/.test(sql)) {
        return {
          rows: [
            { id: 5, hike_id: 18, first_name: "Marco", last_name: "Neri", phone: "3337654321" },
            { id: 6, hike_id: 18, first_name: "Elena", last_name: "Bianchi", phone: null },
          ],
        };
      }
      return { rows: [hikeRow, otherRow] };
    });

    const hikes = await hikeRepository.findHikesByHikerId(4);

    assert.deepEqual(hikes, [
      mappedHike([{ id: 5, ...marco }, { id: 6, ...elena }]),
      { ...mappedHike([]), id: 17, partySize: null },
    ]);
    assert.equal(queryMock.mock.callCount(), 2);
    assert.deepEqual(queryMock.mock.calls[0].arguments[1], [4]);
    assert.deepEqual(queryMock.mock.calls[1].arguments[1], [[18, 17]]);
  });

  // Verifies the members are not read when the hiker has no hikes.
  void it("returns an empty list without reading members when there are no hikes", async () => {
    const queryMock = mock.method(pool, "query", async () => ({ rows: [] }));

    assert.deepEqual(await hikeRepository.findHikesByHikerId(4), []);
    assert.equal(queryMock.mock.callCount(), 1);
  });
});
