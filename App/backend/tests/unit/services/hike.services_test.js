import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import hikeRepository from "../../../src/database/hike.repository.js";
import hikeService from "../../../src/services/hike.service.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../../src/errors/ErrorClass.js";

afterEach(() => {
  mock.reset();
});

const HIKER_ID = 4;

const validBody = (overrides = {}) => ({
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2099-11-01T07:00:00+01:00",
  expectedReturnAt: "2099-11-01T17:00:00+01:00",
  ...overrides,
});

const savedHike = {
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2099-11-01T06:00:00.000Z",
  expectedReturnAt: "2099-11-01T16:00:00.000Z",
  createdAt: "2099-10-31T08:00:00.000Z",
};

function mockCreateHike({ departureOk = true, noOverlap = true } = {}) {
  return mock.method(hikeRepository, "createHike", async () => ({
    departureOk,
    noOverlap,
    hike: departureOk && noOverlap ? savedHike : null,
  }));
}

async function assertInvalidInput(body, message) {
  const createMock = mockCreateHike();

  await assert.rejects(hikeService.registerHike(HIKER_ID, body), (error) => {
    assert.ok(error instanceof BadRequestError);
    assert.equal(error.statusCode, 400);
    assert.equal(error.code, "INVALID_INPUT");
    assert.equal(error.message, message);
    return true;
  });
  assert.equal(createMock.mock.callCount(), 0);
}

void describe("registerHike_unit", () => {
  // Verifies a valid hike is trimmed, converted to UTC, saved for the hiker and returned.
  void it("saves the normalized hike for the hiker and returns it", async () => {
    const createMock = mockCreateHike();

    const result = await hikeService.registerHike(
      HIKER_ID,
      validBody({
        destination: "  Monviso summit ",
        passagePoints: [" Chiaretto lake", "Viso Mozzo "],
      }),
    );

    assert.deepEqual(result, savedHike);
    assert.deepEqual(createMock.mock.calls[0].arguments[0], {
      hikerId: HIKER_ID,
      destination: "Monviso summit",
      route: "Via the Chiaretto lake",
      passagePoints: ["Chiaretto lake", "Viso Mozzo"],
      departureAt: "2099-11-01T06:00:00.000Z",
      expectedReturnAt: "2099-11-01T16:00:00.000Z",
      partySize: null,
      partyMembers: [],
    });
  });

  // Verifies a hike without passage points, missing or null, is saved with an empty list.
  void it("saves an empty list when passagePoints is missing or null", async () => {
    const createMock = mockCreateHike();
    const withoutPoints = validBody();
    delete withoutPoints.passagePoints;

    await hikeService.registerHike(HIKER_ID, withoutPoints);
    await hikeService.registerHike(
      HIKER_ID,
      validBody({ passagePoints: null }),
    );

    assert.deepEqual(createMock.mock.calls[0].arguments[0].passagePoints, []);
    assert.deepEqual(createMock.mock.calls[1].arguments[0].passagePoints, []);
  });

  // Verifies a body that is not a JSON object is rejected before the database is used.
  void it("rejects a body that is not an object", async () => {
    await assertInvalidInput(undefined, "Request body must be a JSON object.");
    await assertInvalidInput([], "Request body must be a JSON object.");
  });

  // Verifies a missing text field is rejected.
  void it("rejects a missing destination", async () => {
    await assertInvalidInput(
      validBody({ destination: undefined }),
      "destination is required.",
    );
  });

  // Verifies a text containing a NUL character is rejected.
  void it("rejects a destination with a NUL character", async () => {
    await assertInvalidInput(
      validBody({ destination: "Monviso\u0000summit" }),
      "destination cannot contain NUL characters.",
    );
  });

  // Verifies the length limit of 200 characters is inclusive and an empty text is rejected.
  void it("accepts a destination of 200 characters and rejects 201 or an empty one", async () => {
    const createMock = mockCreateHike();
    await hikeService.registerHike(
      HIKER_ID,
      validBody({ destination: "a".repeat(200) }),
    );
    assert.equal(createMock.mock.callCount(), 1);

    await assertInvalidInput(
      validBody({ destination: "a".repeat(201) }),
      "destination must be between 1 and 200 characters.",
    );
    await assertInvalidInput(
      validBody({ destination: "   " }),
      "destination must be between 1 and 200 characters.",
    );
  });

  // Verifies passagePoints must be a list.
  void it("rejects passagePoints that is not a list", async () => {
    await assertInvalidInput(
      validBody({ passagePoints: "Viso Mozzo" }),
      "passagePoints must be an array of strings.",
    );
  });

  // Verifies at most 20 passage points are accepted.
  void it("rejects more than 20 passage points", async () => {
    await assertInvalidInput(
      validBody({
        passagePoints: Array.from({ length: 21 }, (_, i) => `Point ${i + 1}`),
      }),
      "passagePoints cannot contain more than 20 items.",
    );
  });

  // Verifies each passage point follows the same text rules.
  void it("rejects an empty passage point", async () => {
    await assertInvalidInput(
      validBody({ passagePoints: ["Chiaretto lake", ""] }),
      "Each passage point must be between 1 and 100 characters.",
    );
  });

  // Verifies a date that is not a string or has no offset is rejected.
  void it("rejects a date that is missing or without an offset", async () => {
    await assertInvalidInput(
      validBody({ departureAt: undefined }),
      "departureAt must be a valid ISO 8601 date-time with an offset.",
    );
    await assertInvalidInput(
      validBody({ expectedReturnAt: "2099-11-01T17:00:00" }),
      "expectedReturnAt must be a valid ISO 8601 date-time with an offset.",
    );
  });

  // Verifies a time of day that does not exist is rejected.
  void it("rejects an invalid time", async () => {
    await assertInvalidInput(
      validBody({ departureAt: "2099-11-01T24:00:00Z" }),
      "departureAt contains an invalid time.",
    );
  });

  // Verifies a calendar day that does not exist is rejected.
  void it("rejects an invalid calendar date", async () => {
    await assertInvalidInput(
      validBody({ departureAt: "2099-02-30T07:00:00Z" }),
      "departureAt contains an invalid calendar date.",
    );
  });

  // Verifies the return must come after the departure.
  void it("rejects a return that is not after the departure", async () => {
    await assertInvalidInput(
      validBody({ expectedReturnAt: validBody().departureAt }),
      "expectedReturnAt must be after departureAt.",
    );
  });

  // Verifies a departure that is not in the future is answered with 422 DEPARTURE_IN_PAST.
  void it("rejects a departure in the past with 422 DEPARTURE_IN_PAST", async () => {
    mockCreateHike({ departureOk: false });

    await assert.rejects(hikeService.registerHike(HIKER_ID, validBody()), {
      name: "UnprocessableEntityError",
      statusCode: 422,
      code: "DEPARTURE_IN_PAST",
    });
  });

  // Verifies a hike that overlaps another hike of the hiker is answered with 409 OVERLAPPING_HIKE.
  void it("rejects an overlapping hike with 409 OVERLAPPING_HIKE", async () => {
    mockCreateHike({ noOverlap: false });

    await assert.rejects(hikeService.registerHike(HIKER_ID, validBody()), {
      name: "ConflictError",
      statusCode: 409,
      code: "OVERLAPPING_HIKE",
    });
  });
});

void describe("getPredefinedHikes_unit", () => {
  // Verifies the predefined hikes of the repository are returned unchanged.
  void it("returns the predefined hikes of the repository", async () => {
    const hikes = [
      {
        id: 1,
        destination: "Monviso summit",
        route: "Via the lake",
        passagePoints: [],
      },
    ];
    mock.method(hikeRepository, "findAllPredefinedHikes", async () => hikes);

    assert.equal(await hikeService.getPredefinedHikes(), hikes);
  });
});

void describe("getMyHikes_unit", () => {
  // Verifies the hikes are read for the given hiker and returned unchanged.
  void it("returns the hikes of the given hiker", async () => {
    const listMock = mock.method(
      hikeRepository,
      "findHikesByHikerId",
      async () => [savedHike],
    );

    assert.deepEqual(await hikeService.getMyHikes(HIKER_ID), [savedHike]);
    assert.deepEqual(listMock.mock.calls[0].arguments, [HIKER_ID]);
  });
});

void describe("getActiveHikes_unit", () => {
  // Verifies the active hikes of the repository are returned unchanged.
  void it("returns the active hikes of the repository", async () => {
    const activeHikes = [{ id: 18, overdue: true, missing: false }];
    const findMock = mock.method(
      hikeRepository,
      "findActiveHikes",
      async () => activeHikes,
    );

    assert.deepEqual(await hikeService.getActiveHikes(), activeHikes);
    assert.equal(findMock.mock.callCount(), 1);
  });
});

void describe("completeHike_unit", () => {
  const completedHike = {
    ...savedHike,
    completedAt: "2099-11-01T15:20:00.000Z",
    status: "completed",
    overdue: false,
  };

  // Verifies a valid numeric string id is parsed and passed to the repository.
  void it("completes the hike for the hiker and returns it", async () => {
    const completeMock = mock.method(hikeRepository, "completeHike", async () => ({
      found: true,
      hike: completedHike,
    }));

    const result = await hikeService.completeHike(HIKER_ID, "18");

    assert.deepEqual(result, completedHike);
    assert.deepEqual(completeMock.mock.calls[0].arguments, [HIKER_ID, 18]);
  });

  // Verifies non-positive or non-integer path ids are rejected with 400 INVALID_INPUT.
  void it("rejects invalid hike ids with 400 INVALID_INPUT", async () => {
    const completeMock = mock.method(hikeRepository, "completeHike");

    for (const rawId of [undefined, "", "0", "-3", "1.5", "1e3", " 18", "abc", "2147483648"]) {
      await assert.rejects(hikeService.completeHike(HIKER_ID, rawId), (error) => {
        assert.ok(error instanceof BadRequestError);
        assert.equal(error.statusCode, 400);
        assert.equal(error.code, "INVALID_INPUT");
        return true;
      });
    }
    assert.equal(completeMock.mock.callCount(), 0);
  });

  // Verifies a missing hike or another hiker's hike is rejected with 404 HIKE_NOT_FOUND.
  void it("rejects an unknown or other hiker's hike with 404 HIKE_NOT_FOUND", async () => {
    mock.method(hikeRepository, "completeHike", async () => ({ found: false, hike: null }));

    await assert.rejects(hikeService.completeHike(HIKER_ID, "18"), (error) => {
      assert.ok(error instanceof NotFoundError);
      assert.equal(error.statusCode, 404);
      assert.equal(error.code, "HIKE_NOT_FOUND");
      return true;
    });
  });

  // Verifies a hike already completed or cancelled is rejected with 409 HIKE_ALREADY_COMPLETED.
  void it("rejects an already completed hike with 409 HIKE_ALREADY_COMPLETED", async () => {
    mock.method(hikeRepository, "completeHike", async () => ({ found: true, hike: null }));

    await assert.rejects(hikeService.completeHike(HIKER_ID, "18"), (error) => {
      assert.ok(error instanceof ConflictError);
      assert.equal(error.statusCode, 409);
      assert.equal(error.code, "HIKE_ALREADY_COMPLETED");
      return true;
    });
  });
});
