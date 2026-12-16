import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import app from "../../../src/app.js";
import authRepository from "../../../src/database/auth.repository.js";
import hikeRepository from "../../../src/database/hike.repository.js";

const originalJwtSecret = process.env.JWT_SECRET;
const testJwtSecret = "hike-party-integration-test-secret";
const server = app.listen(0, "127.0.0.1");
let baseUrl;

const ADA = { id: 12, first_name: "Ada", last_name: "Lovelace", role: "hiker" };
const GIULIA = { id: 3, first_name: "Giulia", last_name: "Bianchi", role: "employee" };
const MARIO = { id: 2, first_name: "Mario", last_name: "Rossi", role: "warden" };

const marco = { firstName: "Marco", lastName: "Neri", phone: "3337654321" };
const elena = { firstName: "Elena", lastName: "Bianchi", phone: null };

const savedHike = {
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2099-11-01T06:00:00.000Z",
  expectedReturnAt: "2099-11-01T16:00:00.000Z",
  createdAt: "2099-10-31T08:00:00.000Z",
  partySize: 3,
  partyMembers: [{ id: 5, ...marco }, { id: 6, ...elena }],
};

const hikeBody = {
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2099-11-01T07:00:00+01:00",
  expectedReturnAt: "2099-11-01T17:00:00+01:00",
};

before(async () => {
  process.env.JWT_SECRET = testJwtSecret;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.once("listening", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

beforeEach(() => {
  mock.method(console, "error", () => {});
  mock.method(authRepository, "findUserById", async (id) => [ADA, GIULIA, MARIO].find((user) => user.id === id) ?? null);
});

afterEach(() => {
  mock.reset();
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });

  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
});

function loginCookie({ id, role }) {
  const token = jwt.sign({ id, email: `${role}@example.com`, role }, testJwtSecret, { expiresIn: "1d" });
  return `token=${token}`;
}

const hikerCookie = loginCookie({ id: 12, role: "hiker" });
const employeeCookie = loginCookie({ id: 3, role: "employee" });
const wardenCookie = loginCookie({ id: 2, role: "warden" });

async function request(method, path, cookie, body, rawBody) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body !== undefined || rawBody !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(rawBody === undefined ? {} : { body: rawBody }),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}

function mockUpdateHikeParty({ found = true, notCompleted = true, departureOk = true } = {}) {
  return mock.method(hikeRepository, "updateHikeParty", async () => ({
    found,
    notCompleted,
    departureOk,
    hike: found && notCompleted && departureOk ? savedHike : null,
  }));
}

function assertError(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.body.error, code);
  assert.equal(typeof response.body.message, "string");
}

void describe("PUT /api/v1/hikes/:id/party", () => {
  // Verifies a valid party replaces the one of the hiker's hike and the hike is answered with 200.
  void it("answers 200 with the hike and its new party", async () => {
    const updateMock = mockUpdateHikeParty();

    const response = await request("PUT", "/hikes/18/party", hikerCookie, {
      partySize: 3,
      partyMembers: [{ firstName: " Marco ", lastName: "Neri", phone: "3337654321" }, { firstName: "Elena", lastName: "Bianchi", phone: "" }],
    });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, savedHike);
    assert.deepEqual(updateMock.mock.calls[0].arguments, [
      { hikeId: 18, hikerId: 12, partySize: 3, partyMembers: [marco, elena] },
    ]);
  });

  // Verifies an empty body clears the party.
  void it("clears the party with an empty body", async () => {
    const updateMock = mockUpdateHikeParty();

    const response = await request("PUT", "/hikes/18/party", hikerCookie, {});

    assert.equal(response.status, 200);
    assert.deepEqual(updateMock.mock.calls[0].arguments[0], { hikeId: 18, hikerId: 12, partySize: null, partyMembers: [] });
  });

  // Verifies an id that is not a positive integer is answered with 400 and nothing is changed.
  void it("answers 400 INVALID_INPUT for an invalid id", async () => {
    const updateMock = mockUpdateHikeParty();

    for (const id of ["abc", "0", "-3", "1.5", "2147483648"]) {
      assertError(await request("PUT", `/hikes/${id}/party`, hikerCookie, { partySize: 2 }), 400, "INVALID_INPUT");
    }
    assert.equal(updateMock.mock.callCount(), 0);
  });

  // Verifies an id with an invalid URL encoding is answered with 400.
  void it("answers 400 INVALID_INPUT for an id with an invalid encoding", async () => {
    const updateMock = mockUpdateHikeParty();

    assertError(await request("PUT", "/hikes/%E0%A4%A/party", hikerCookie, { partySize: 2 }), 400, "INVALID_INPUT");
    assert.equal(updateMock.mock.callCount(), 0);
  });

  // Verifies keys other than the party, like the route, are answered with 400 and nothing is changed.
  void it("answers 400 INVALID_INPUT for an unknown key", async () => {
    const updateMock = mockUpdateHikeParty();

    assertError(await request("PUT", "/hikes/18/party", hikerCookie, { partySize: 2, route: "Via the north face" }), 400, "INVALID_INPUT");
    assert.equal(updateMock.mock.callCount(), 0);
  });

  // Verifies more members than partySize - 1 are answered with 400 and nothing is changed.
  void it("answers 400 INVALID_INPUT for too many members", async () => {
    const updateMock = mockUpdateHikeParty();

    assertError(await request("PUT", "/hikes/18/party", hikerCookie, { partySize: 2, partyMembers: [marco, elena] }), 400, "INVALID_INPUT");
    assert.equal(updateMock.mock.callCount(), 0);
  });

  // Verifies members without a party size are answered with 400 and nothing is changed.
  void it("answers 400 INVALID_INPUT for members without a party size", async () => {
    const updateMock = mockUpdateHikeParty();

    assertError(await request("PUT", "/hikes/18/party", hikerCookie, { partyMembers: [marco] }), 400, "INVALID_INPUT");
    assert.equal(updateMock.mock.callCount(), 0);
  });

  // Verifies a member with an unknown key or an invalid phone is answered with 400 and nothing is changed.
  void it("answers 400 INVALID_INPUT for an invalid member", async () => {
    const updateMock = mockUpdateHikeParty();

    assertError(await request("PUT", "/hikes/18/party", hikerCookie, { partySize: 2, partyMembers: [{ ...marco, email: "m@example.com" }] }), 400, "INVALID_INPUT");
    assertError(await request("PUT", "/hikes/18/party", hikerCookie, { partySize: 2, partyMembers: [{ ...marco, phone: "+39333765" }] }), 400, "INVALID_INPUT");
    assert.equal(updateMock.mock.callCount(), 0);
  });

  // Verifies a malformed JSON body is answered with 400 and nothing is changed.
  void it("answers 400 INVALID_INPUT for malformed JSON", async () => {
    const updateMock = mockUpdateHikeParty();

    assertError(await request("PUT", "/hikes/18/party", hikerCookie, undefined, "{\"partySize\": 2,"), 400, "INVALID_INPUT");
    assert.equal(updateMock.mock.callCount(), 0);
  });

  // Verifies a request without a JSON body is answered with 400 and nothing is changed.
  void it("answers 400 INVALID_INPUT without a body", async () => {
    const updateMock = mockUpdateHikeParty();

    assertError(await request("PUT", "/hikes/18/party", hikerCookie), 400, "INVALID_INPUT");
    assertError(await request("PUT", "/hikes/18/party", hikerCookie, undefined, "[]"), 400, "INVALID_INPUT");
    assert.equal(updateMock.mock.callCount(), 0);
  });

  // Verifies a hike that does not exist or belongs to another hiker is answered with 404 HIKE_NOT_FOUND.
  void it("answers 404 HIKE_NOT_FOUND for a hike that is not the hiker's", async () => {
    mockUpdateHikeParty({ found: false, notCompleted: false, departureOk: false });

    assertError(await request("PUT", "/hikes/18/party", hikerCookie, { partySize: 2 }), 404, "HIKE_NOT_FOUND");
  });

  // Verifies a completed or cancelled hike is answered with 409 HIKE_ALREADY_COMPLETED.
  void it("answers 409 HIKE_ALREADY_COMPLETED for a completed hike", async () => {
    mockUpdateHikeParty({ notCompleted: false, departureOk: false });

    assertError(await request("PUT", "/hikes/18/party", hikerCookie, { partySize: 2 }), 409, "HIKE_ALREADY_COMPLETED");
  });

  // Verifies a hike that has already started is answered with 422 DEPARTURE_IN_PAST.
  void it("answers 422 DEPARTURE_IN_PAST for a hike that has started", async () => {
    mockUpdateHikeParty({ departureOk: false });

    assertError(await request("PUT", "/hikes/18/party", hikerCookie, { partySize: 2 }), 422, "DEPARTURE_IN_PAST");
  });

  // Verifies an unexpected database error is answered with 500 INTERNAL_ERROR.
  void it("answers 500 INTERNAL_ERROR when the database fails", async () => {
    mock.method(hikeRepository, "updateHikeParty", async () => {
      throw new Error("database unavailable");
    });

    assertError(await request("PUT", "/hikes/18/party", hikerCookie, { partySize: 2 }), 500, "INTERNAL_ERROR");
  });

  // Verifies the endpoint requires a login.
  void it("answers 401 NOT_AUTHENTICATED without a login", async () => {
    const updateMock = mockUpdateHikeParty();

    assertError(await request("PUT", "/hikes/18/party", undefined, { partySize: 2 }), 401, "NOT_AUTHENTICATED");
    assert.equal(updateMock.mock.callCount(), 0);
  });

  // Verifies staff cannot change the party of a hike.
  void it("answers 403 FORBIDDEN_ROLE to staff", async () => {
    const updateMock = mockUpdateHikeParty();

    assertError(await request("PUT", "/hikes/18/party", employeeCookie, { partySize: 2 }), 403, "FORBIDDEN_ROLE");
    assertError(await request("PUT", "/hikes/18/party", wardenCookie, { partySize: 2 }), 403, "FORBIDDEN_ROLE");
    assert.equal(updateMock.mock.callCount(), 0);
  });
});

void describe("POST /api/v1/hikes with a party", () => {
  // Verifies the party is registered with the hike and answered with 201.
  void it("answers 201 with the hike and its party", async () => {
    const createMock = mock.method(hikeRepository, "createHike", async () => ({ departureOk: true, noOverlap: true, hike: savedHike }));

    const response = await request("POST", "/hikes", hikerCookie, { ...hikeBody, partySize: 3, partyMembers: [marco, { ...elena, phone: undefined }] });

    assert.equal(response.status, 201);
    assert.deepEqual(response.body, savedHike);
    assert.equal(createMock.mock.calls[0].arguments[0].partySize, 3);
    assert.deepEqual(createMock.mock.calls[0].arguments[0].partyMembers, [marco, elena]);
  });

  // Verifies an invalid party is answered with 400 and nothing is saved.
  void it("answers 400 INVALID_INPUT for an invalid party", async () => {
    const createMock = mock.method(hikeRepository, "createHike");

    for (const party of [{ partySize: 0 }, { partyMembers: [marco] }, { partySize: 1, partyMembers: [marco] }, { partySize: 2, partyMembers: "Marco" }]) {
      assertError(await request("POST", "/hikes", hikerCookie, { ...hikeBody, ...party }), 400, "INVALID_INPUT");
    }
    assert.equal(createMock.mock.callCount(), 0);
  });
});

void describe("GET /api/v1/me/hikes with parties", () => {
  // Verifies the hikes of the hiker are answered with their party.
  void it("answers 200 with the party of each hike", async () => {
    const withoutParty = { ...savedHike, id: 17, partySize: null, partyMembers: [] };
    mock.method(hikeRepository, "findHikesByHikerId", async () => [savedHike, withoutParty]);

    const response = await request("GET", "/me/hikes", hikerCookie);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, [savedHike, withoutParty]);
  });
});
