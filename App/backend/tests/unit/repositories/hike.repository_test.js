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
};

const mappedHike = {
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2099-11-01T06:00:00.000Z",
  expectedReturnAt: "2099-11-01T16:00:00.000Z",
  createdAt: "2099-10-31T08:00:00.000Z",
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

void describe("createHike_unit", () => {
  // Verifies the hike values are sent as parameters and the saved hike is returned.
  void it("saves the hike and returns it", async () => {
    const queryMock = mockQuery([{ departure_ok: true, return_ok: true, ...hikeRow }]);

    assert.deepEqual(await hikeRepository.createHike(newHike), { departureOk: true, returnOk: true, hike: mappedHike });
    assert.deepEqual(queryMock.mock.calls[0].arguments[1], [
      4,
      "Monviso summit",
      "Via the Chiaretto lake",
      ["Chiaretto lake", "Viso Mozzo"],
      "2099-11-01T06:00:00.000Z",
      "2099-11-01T16:00:00.000Z",
    ]);
  });

  // Verifies no hike is returned when a time check fails, together with the failed check.
  void it("returns hike null when a time check fails", async () => {
    mockQuery([{ departure_ok: false, return_ok: true, id: null }]);

    assert.deepEqual(await hikeRepository.createHike(newHike), { departureOk: false, returnOk: true, hike: null });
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
