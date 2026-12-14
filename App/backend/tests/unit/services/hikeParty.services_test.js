import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import hikeRepository from "../../../src/database/hike.repository.js";
import hikeService from "../../../src/services/hike.service.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnprocessableEntityError,
} from "../../../src/errors/ErrorClass.js";

afterEach(() => {
  mock.reset();
});

const HIKER_ID = 4;
const MAX_PG_INT = 2147483647;

const marco = { firstName: "Marco", lastName: "Neri", phone: "3337654321" };
const elena = { firstName: "Elena", lastName: "Bianchi", phone: null };

const hikeBody = (overrides = {}) => ({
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
  partySize: 3,
  partyMembers: [{ id: 5, ...marco }],
};

function mockCreateHike() {
  return mock.method(hikeRepository, "createHike", async () => ({ departureOk: true, noOverlap: true, hike: savedHike }));
}

function mockUpdateHikeParty({ found = true, notCompleted = true, departureOk = true } = {}) {
  return mock.method(hikeRepository, "updateHikeParty", async () => ({
    found,
    notCompleted,
    departureOk,
    hike: found && notCompleted && departureOk ? savedHike : null,
  }));
}

async function registeredParty(party) {
  const createMock = mockCreateHike();
  await hikeService.registerHike(HIKER_ID, hikeBody(party));
  const { partySize, partyMembers } = createMock.mock.calls[0].arguments[0];
  mock.reset();
  return { partySize, partyMembers };
}

function assertInvalidInputError(error, message) {
  assert.ok(error instanceof BadRequestError);
  assert.equal(error.statusCode, 400);
  assert.equal(error.code, "INVALID_INPUT");
  assert.equal(error.message, message);
  return true;
}

// Registers a hike with the given party, expects 400 INVALID_INPUT with the message and checks nothing was saved.
async function assertInvalidParty(party, message) {
  const createMock = mockCreateHike();

  await assert.rejects(hikeService.registerHike(HIKER_ID, hikeBody(party)), (error) => assertInvalidInputError(error, message));
  assert.equal(createMock.mock.callCount(), 0);
  mock.reset();
}

// Updates a party with the given id and body, expects 400 INVALID_INPUT with the message and checks nothing was saved.
async function assertInvalidUpdate(rawId, body, message) {
  const updateMock = mockUpdateHikeParty();

  await assert.rejects(hikeService.updateHikeParty(HIKER_ID, rawId, body), (error) => assertInvalidInputError(error, message));
  assert.equal(updateMock.mock.callCount(), 0);
  mock.reset();
}

void describe("registerHike party_unit", () => {
  // Verifies the party size and the trimmed members are saved in the order they were sent.
  void it("saves the party size and the trimmed members in order", async () => {
    const party = await registeredParty({
      partySize: 4,
      partyMembers: [
        { firstName: "  Marco ", lastName: " Neri ", phone: " 3337654321 " },
        { firstName: "Elena", lastName: "Bianchi" },
      ],
    });

    assert.deepEqual(party, {
      partySize: 4,
      partyMembers: [
        { firstName: "Marco", lastName: "Neri", phone: "3337654321" },
        { firstName: "Elena", lastName: "Bianchi", phone: null },
      ],
    });
  });

  // Verifies the hike with its party is returned as the repository saved it.
  void it("returns the saved hike with its party", async () => {
    mockCreateHike();

    assert.deepEqual(await hikeService.registerHike(HIKER_ID, hikeBody({ partySize: 3, partyMembers: [marco] })), savedHike);
  });

  // Verifies no information about the party is accepted, as for MH-20 (missing, null or an empty list).
  void it("accepts a hike without any information about the party", async () => {
    const none = { partySize: null, partyMembers: [] };

    assert.deepEqual(await registeredParty({}), none);
    assert.deepEqual(await registeredParty({ partySize: null, partyMembers: null }), none);
    assert.deepEqual(await registeredParty({ partyMembers: [] }), none);
  });

  // Verifies the number of people can be given without the details of any member.
  void it("accepts a party size without members", async () => {
    assert.deepEqual(await registeredParty({ partySize: 5 }), { partySize: 5, partyMembers: [] });
  });

  // Verifies a hiker going alone gives a party size of 1 and no members.
  void it("accepts a party size of 1 without members", async () => {
    assert.deepEqual(await registeredParty({ partySize: 1, partyMembers: [] }), { partySize: 1, partyMembers: [] });
  });

  // Verifies the details of only some of the other members are accepted.
  void it("accepts fewer members than the other people of the party", async () => {
    const party = await registeredParty({ partySize: 5, partyMembers: [marco] });

    assert.deepEqual(party, { partySize: 5, partyMembers: [marco] });
  });

  // Verifies the details of all the other members, partySize - 1, are accepted.
  void it("accepts partySize - 1 members", async () => {
    const party = await registeredParty({ partySize: 3, partyMembers: [marco, elena] });

    assert.deepEqual(party.partyMembers, [marco, elena]);
  });

  // Verifies more members than the other people of the party are rejected, also for a hiker going alone.
  void it("rejects more than partySize - 1 members", async () => {
    const message = "partyMembers cannot contain more than partySize - 1 members.";

    await assertInvalidParty({ partySize: 2, partyMembers: [marco, elena] }, message);
    await assertInvalidParty({ partySize: 1, partyMembers: [marco] }, message);
  });

  // Verifies members are rejected when the party size is missing or null.
  void it("rejects members without a party size", async () => {
    const message = "partySize is required when partyMembers is not empty.";

    await assertInvalidParty({ partyMembers: [marco] }, message);
    await assertInvalidParty({ partySize: null, partyMembers: [marco] }, message);
  });

  // Verifies the largest PostgreSQL integer is accepted as party size.
  void it("accepts a party size of 2147483647", async () => {
    assert.equal((await registeredParty({ partySize: MAX_PG_INT })).partySize, MAX_PG_INT);
  });

  // Verifies a party size that is not a positive integer is rejected.
  void it("rejects a party size that is not a positive integer", async () => {
    const message = "partySize must be a positive integer.";

    for (const partySize of [0, -1, 2.5, MAX_PG_INT + 1, "3", true, [], {}]) {
      await assertInvalidParty({ partySize }, message);
    }
  });

  // Verifies partyMembers must be a list.
  void it("rejects partyMembers that is not a list", async () => {
    await assertInvalidParty({ partySize: 3, partyMembers: marco }, "partyMembers must be a list.");
    await assertInvalidParty({ partySize: 3, partyMembers: "Marco Neri" }, "partyMembers must be a list.");
  });

  // Verifies each member must be an object.
  void it("rejects a member that is not an object", async () => {
    for (const member of [null, "Marco Neri", 7, [marco]]) {
      await assertInvalidParty({ partySize: 3, partyMembers: [member] }, "Each party member must be an object.");
    }
  });

  // Verifies a member with a key other than firstName, lastName and phone is rejected.
  void it("rejects a member with an unknown key", async () => {
    await assertInvalidParty(
      { partySize: 3, partyMembers: [{ ...marco, email: "marco@example.com" }] },
      "Unknown field in party member: email.",
    );
  });

  // Verifies the first and last name of a member are required.
  void it("rejects a member without a first or last name", async () => {
    await assertInvalidParty({ partySize: 3, partyMembers: [{ lastName: "Neri" }] }, "firstName is required.");
    await assertInvalidParty({ partySize: 3, partyMembers: [{ firstName: "Marco", lastName: null }] }, "lastName is required.");
    await assertInvalidParty({ partySize: 3, partyMembers: [{ firstName: 7, lastName: "Neri" }] }, "firstName is required.");
  });

  // Verifies the name limit of 100 characters is inclusive and an empty name is rejected.
  void it("accepts names of 100 characters and rejects 101 or an empty one", async () => {
    const long = "a".repeat(100);
    const party = await registeredParty({ partySize: 2, partyMembers: [{ firstName: long, lastName: long }] });
    assert.deepEqual(party.partyMembers, [{ firstName: long, lastName: long, phone: null }]);

    await assertInvalidParty(
      { partySize: 2, partyMembers: [{ firstName: "a".repeat(101), lastName: "Neri" }] },
      "firstName must be between 1 and 100 characters.",
    );
    await assertInvalidParty(
      { partySize: 2, partyMembers: [{ firstName: "Marco", lastName: "   " }] },
      "lastName must be between 1 and 100 characters.",
    );
  });

  // Verifies a name containing a NUL character is rejected.
  void it("rejects a name with a NUL character", async () => {
    await assertInvalidParty(
      { partySize: 2, partyMembers: [{ firstName: "Mar\u0000co", lastName: "Neri" }] },
      "firstName cannot contain NUL characters.",
    );
  });

  // Verifies a missing, null, empty or blank phone is saved as no phone.
  void it("saves no phone when the phone is missing, null or empty", async () => {
    const party = await registeredParty({
      partySize: 5,
      partyMembers: [
        { firstName: "A", lastName: "One" },
        { firstName: "B", lastName: "Two", phone: null },
        { firstName: "C", lastName: "Three", phone: "" },
        { firstName: "D", lastName: "Four", phone: "   " },
      ],
    });

    assert.deepEqual(party.partyMembers.map((member) => member.phone), [null, null, null, null]);
  });

  // Verifies the phone limit of 10 digits is inclusive.
  void it("accepts a phone of 10 digits", async () => {
    const party = await registeredParty({ partySize: 2, partyMembers: [{ ...marco, phone: "0123456789" }] });

    assert.equal(party.partyMembers[0].phone, "0123456789");
  });

  // Verifies a phone that is not only digits or is longer than 10 characters is rejected, like the registration phone.
  void it("rejects a phone that is too long or not only digits", async () => {
    const message = "Phone number must contain only digits and be at most 10 characters long.";

    for (const phone of ["01234567890", "+393337654", "333 765432", "333-765432", "phone"]) {
      await assertInvalidParty({ partySize: 2, partyMembers: [{ ...marco, phone }] }, message);
    }
  });

  // Verifies a phone that is not a string or contains a NUL character is rejected.
  void it("rejects a phone that is not a string or has a NUL character", async () => {
    await assertInvalidParty({ partySize: 2, partyMembers: [{ ...marco, phone: 3337654321 }] }, "Phone number must be a string.");
    await assertInvalidParty(
      { partySize: 2, partyMembers: [{ ...marco, phone: "333\u00007654" }] },
      "Phone number cannot contain NUL characters.",
    );
  });
});

void describe("updateHikeParty_unit", () => {
  // Verifies the id is parsed, the party normalized and replaced on the hiker's hike, and the hike returned.
  void it("replaces the party of the hiker's hike and returns the hike", async () => {
    const updateMock = mockUpdateHikeParty();

    const result = await hikeService.updateHikeParty(HIKER_ID, "18", {
      partySize: 3,
      partyMembers: [{ firstName: " Marco ", lastName: "Neri ", phone: " 3337654321 " }, { firstName: "Elena", lastName: "Bianchi", phone: "" }],
    });

    assert.deepEqual(result, savedHike);
    assert.deepEqual(updateMock.mock.calls[0].arguments, [
      { hikeId: 18, hikerId: HIKER_ID, partySize: 3, partyMembers: [marco, elena] },
    ]);
  });

  // Verifies the body is the whole party: missing or null fields clear what is stored.
  void it("clears the party when the fields are missing or null", async () => {
    const updateMock = mockUpdateHikeParty();

    await hikeService.updateHikeParty(HIKER_ID, "18", {});
    await hikeService.updateHikeParty(HIKER_ID, "18", { partySize: null, partyMembers: null });
    await hikeService.updateHikeParty(HIKER_ID, "18", { partySize: 4 });

    const saved = updateMock.mock.calls.map((call) => call.arguments[0]);
    assert.deepEqual(saved.map(({ partySize, partyMembers }) => ({ partySize, partyMembers })), [
      { partySize: null, partyMembers: [] },
      { partySize: null, partyMembers: [] },
      { partySize: 4, partyMembers: [] },
    ]);
  });

  // Verifies the largest PostgreSQL integer is accepted as hike id.
  void it("accepts the hike id 2147483647", async () => {
    const updateMock = mockUpdateHikeParty();

    await hikeService.updateHikeParty(HIKER_ID, String(MAX_PG_INT), {});

    assert.equal(updateMock.mock.calls[0].arguments[0].hikeId, MAX_PG_INT);
  });

  // Verifies an id that is not a positive integer in the PostgreSQL range is rejected before the database is used.
  void it("rejects an id that is not a positive integer", async () => {
    for (const rawId of ["0", "-1", "abc", "1.5", "1e3", " 18", "", "2147483648", "99999999999999999999", undefined]) {
      await assertInvalidUpdate(rawId, {}, "id must be a positive integer.");
    }
  });

  // Verifies a body that is not a JSON object is rejected.
  void it("rejects a body that is not an object", async () => {
    for (const body of [undefined, null, [], "partySize", 3]) {
      await assertInvalidUpdate("18", body, "Request body must be a JSON object.");
    }
  });

  // Verifies keys other than partySize and partyMembers are rejected, so the route and times cannot be changed here.
  void it("rejects an unknown key in the body", async () => {
    await assertInvalidUpdate("18", { partySize: 2, route: "Via the north face" }, "Unknown field in request body: route.");
    await assertInvalidUpdate("18", { departureAt: "2099-11-01T08:00:00Z" }, "Unknown field in request body: departureAt.");
  });

  // Verifies the update follows the same party rules as the registration.
  void it("applies the same party rules as the registration", async () => {
    await assertInvalidUpdate("18", { partySize: 2, partyMembers: [marco, elena] }, "partyMembers cannot contain more than partySize - 1 members.");
    await assertInvalidUpdate("18", { partyMembers: [marco] }, "partySize is required when partyMembers is not empty.");
    await assertInvalidUpdate("18", { partySize: 0 }, "partySize must be a positive integer.");
    await assertInvalidUpdate("18", { partySize: 2, partyMembers: {} }, "partyMembers must be a list.");
    await assertInvalidUpdate("18", { partySize: 2, partyMembers: [{ ...marco, phone: "12345678901" }] }, "Phone number must contain only digits and be at most 10 characters long.");
    await assertInvalidUpdate("18", { partySize: 2, partyMembers: [{ firstName: "Marco" }] }, "lastName is required.");
  });

  // Verifies a hike that does not exist or belongs to another hiker is answered with 404 HIKE_NOT_FOUND.
  void it("rejects a hike that is not found with 404 HIKE_NOT_FOUND", async () => {
    mockUpdateHikeParty({ found: false, notCompleted: false, departureOk: false });

    await assert.rejects(hikeService.updateHikeParty(HIKER_ID, "18", {}), (error) => {
      assert.ok(error instanceof NotFoundError);
      assert.equal(error.statusCode, 404);
      assert.equal(error.code, "HIKE_NOT_FOUND");
      return true;
    });
  });

  // Verifies a completed or cancelled hike is answered with 409 HIKE_ALREADY_COMPLETED.
  void it("rejects a completed hike with 409 HIKE_ALREADY_COMPLETED", async () => {
    mockUpdateHikeParty({ notCompleted: false, departureOk: false });

    await assert.rejects(hikeService.updateHikeParty(HIKER_ID, "18", {}), (error) => {
      assert.ok(error instanceof ConflictError);
      assert.equal(error.statusCode, 409);
      assert.equal(error.code, "HIKE_ALREADY_COMPLETED");
      return true;
    });
  });

  // Verifies a hike that has already started is answered with 422 DEPARTURE_IN_PAST.
  void it("rejects a hike that has started with 422 DEPARTURE_IN_PAST", async () => {
    mockUpdateHikeParty({ departureOk: false });

    await assert.rejects(hikeService.updateHikeParty(HIKER_ID, "18", {}), (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.statusCode, 422);
      assert.equal(error.code, "DEPARTURE_IN_PAST");
      return true;
    });
  });

  // Verifies a database error is passed on unchanged.
  void it("passes on a repository error", async () => {
    const failure = new Error("database unavailable");
    mock.method(hikeRepository, "updateHikeParty", async () => {
      throw failure;
    });

    await assert.rejects(hikeService.updateHikeParty(HIKER_ID, "18", {}), (error) => error === failure);
  });
});
