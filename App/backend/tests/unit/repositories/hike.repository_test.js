import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import pool from "../../../src/database/connection.js";
import hikeRepository from "../../../src/database/hike.repository.js";

afterEach(() => {
  mock.reset();
});

function mockQuery(rows) {
  return mock.method(pool, "query", async () => ({ rows }));
}

const hikeRow = {
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passage_points: ["Chiaretto lake", "Viso Mozzo"],
  departure_at: new Date("2099-11-01T06:00:00.000Z"),
  expected_return_at: new Date("2099-11-01T16:00:00.000Z"),
  created_at: new Date("2099-10-31T08:00:00.000Z"),
  completed_at: null,
  status: "planned",
  overdue: false,
};

const mappedHike = {
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2099-11-01T06:00:00.000Z",
  expectedReturnAt: "2099-11-01T16:00:00.000Z",
  createdAt: "2099-10-31T08:00:00.000Z",
  partySize: null,
  partyMembers: [],
  completedAt: null,
  status: "planned",
  overdue: false,
};

const newHike = {
  hikerId: 4,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2099-11-01T06:00:00.000Z",
  expectedReturnAt: "2099-11-01T16:00:00.000Z",
};

void describe("findAllPredefinedHikes_unit", () => {
  // Verifies the predefined hikes are read ordered by destination and mapped to camelCase.
  void it("returns the predefined hikes ordered by destination", async () => {
    const queryMock = mockQuery([
      { id: 1, destination: "Monviso summit", route: "Via the Chiaretto lake", passage_points: ["Viso Mozzo"] },
    ]);

    assert.deepEqual(await hikeRepository.findAllPredefinedHikes(), [
      { id: 1, destination: "Monviso summit", route: "Via the Chiaretto lake", passagePoints: ["Viso Mozzo"] },
    ]);
    assert.match(queryMock.mock.calls[0].arguments[0], /ORDER BY destination/);
  });
});

// Mocks a client whose insert statement returns the given row, or fails when failure is given.
function mockClient(row, failure) {
  const client = {
    release: mock.fn(),
    query: mock.fn(async (sql) => {
      if (/INSERT INTO hike/.test(sql)) {
        if (failure) throw failure;
        return { rows: [row] };
      }
      return { rows: [] };
    }),
  };
  mock.method(pool, "connect", async () => client);
  return client;
}

const statements = (client) => client.query.mock.calls.map((call) => call.arguments[0].trim().split(/\s+/)[0]);

void describe("createHike_unit", () => {
  // Verifies the hike is saved in a transaction after the hiker's lock, with the values as parameters, and returned.
  void it("locks the hiker, saves the hike and returns it", async () => {
    const client = mockClient({ departure_ok: true, no_overlap: true, ...hikeRow });

    assert.deepEqual(await hikeRepository.createHike(newHike), { departureOk: true, noOverlap: true, hike: mappedHike });
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "WITH", "COMMIT"]);
    assert.deepEqual(client.query.mock.calls[1].arguments[1], [4]);
    assert.deepEqual(client.query.mock.calls[2].arguments[1], [
      4,
      "Monviso summit",
      "Via the Chiaretto lake",
      ["Chiaretto lake", "Viso Mozzo"],
      "2099-11-01T06:00:00.000Z",
      "2099-11-01T16:00:00.000Z",
      null,
    ]);
    assert.equal(client.release.mock.callCount(), 1);
  });

  // Verifies no hike is returned when a check fails, together with the result of the checks.
  void it("returns hike null when a check fails", async () => {
    mockClient({ departure_ok: true, no_overlap: false, id: null });

    assert.deepEqual(await hikeRepository.createHike(newHike), { departureOk: true, noOverlap: false, hike: null });
  });

  // Verifies a database error rolls the transaction back, releases the client and is passed on.
  void it("rolls back and releases the client on a database error", async () => {
    const failure = new Error("database unavailable");
    const client = mockClient(null, failure);

    await assert.rejects(hikeRepository.createHike(newHike), (error) => error === failure);
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "WITH", "ROLLBACK"]);
    assert.equal(client.release.mock.callCount(), 1);
  });
});

void describe("findHikesByHikerId_unit", () => {
  // Verifies the hikes of the given hiker are read and mapped to camelCase.
  void it("returns the hikes of the hiker", async () => {
    const queryMock = mockQuery([hikeRow]);

    assert.deepEqual(await hikeRepository.findHikesByHikerId(4), [mappedHike]);
    assert.deepEqual(queryMock.mock.calls[0].arguments[1], [4]);
  });
});

void describe("completeHike_unit", () => {
  const completedRow = {
    id: 18,
    destination: "Monviso summit",
    route: "Via the Chiaretto lake",
    passage_points: ["Chiaretto lake", "Viso Mozzo"],
    departure_at: new Date("2099-11-01T06:00:00.000Z"),
    expected_return_at: new Date("2099-11-01T16:00:00.000Z"),
    created_at: new Date("2099-10-31T08:00:00.000Z"),
    party_size: 2,
    completed_at: new Date("2099-11-01T15:20:00.000Z"),
    status: "completed",
    overdue: false,
  };

  const mappedCompletedHike = {
    id: 18,
    destination: "Monviso summit",
    route: "Via the Chiaretto lake",
    passagePoints: ["Chiaretto lake", "Viso Mozzo"],
    departureAt: "2099-11-01T06:00:00.000Z",
    expectedReturnAt: "2099-11-01T16:00:00.000Z",
    createdAt: "2099-10-31T08:00:00.000Z",
    partySize: 2,
    partyMembers: [
      { id: 5, firstName: "Marco", lastName: "Neri", phone: "3337654321" },
    ],
    completedAt: "2099-11-01T15:20:00.000Z",
    status: "completed",
    overdue: false,
  };

  // Verifies an open hike of the hiker is updated once and returned mapped to camelCase with its party members.
  void it("completes the hike and returns found true with the mapped hike", async () => {
    const queryMock = mock.method(pool, "query", async (sql) =>
      /FROM hike_party_member/.test(sql)
        ? {
            rows: [
              {
                id: 5,
                hike_id: 18,
                first_name: "Marco",
                last_name: "Neri",
                phone: "3337654321",
              },
            ],
          }
        : { rows: [completedRow] },
    );

    const result = await hikeRepository.completeHike(4, 18);

    assert.deepEqual(result, { found: true, hike: mappedCompletedHike });
    assert.equal(queryMock.mock.callCount(), 2);
    assert.deepEqual(queryMock.mock.calls[0].arguments[1], [18, 4]);
    assert.deepEqual(queryMock.mock.calls[1].arguments[1], [[18]]);
  });

  // Verifies an already completed or cancelled hike of the hiker returns found true and hike null.
  void it("returns found true and hike null when the hike was already completed", async () => {
    const queryMock = mock.method(pool, "query", async (sql) =>
      /UPDATE hike/.test(sql) ? { rows: [] } : { rows: [{ "?column?": 1 }] },
    );

    const result = await hikeRepository.completeHike(4, 18);

    assert.deepEqual(result, { found: true, hike: null });
    assert.equal(queryMock.mock.callCount(), 2);
    assert.deepEqual(queryMock.mock.calls[1].arguments[1], [18, 4]);
  });

  // Verifies a missing hike or a hike belonging to another hiker returns found false and hike null.
  void it("returns found false and hike null when the hike does not belong to the hiker", async () => {
    const queryMock = mock.method(pool, "query", async () => ({ rows: [] }));

    const result = await hikeRepository.completeHike(4, 999);

    assert.deepEqual(result, { found: false, hike: null });
    assert.equal(queryMock.mock.callCount(), 2);
  });
});