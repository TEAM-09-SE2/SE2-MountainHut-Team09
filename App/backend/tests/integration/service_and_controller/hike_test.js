import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import app from "../../../src/app.js";
import authRepository from "../../../src/database/auth.repository.js";
import hikeRepository from "../../../src/database/hike.repository.js";

const originalJwtSecret = process.env.JWT_SECRET;
const testJwtSecret = "hike-integration-test-secret";
const server = app.listen(0, "127.0.0.1");
let baseUrl;

const ADA = { id: 12, first_name: "Ada", last_name: "Lovelace", role: "hiker" };
const GIULIA = { id: 3, first_name: "Giulia", last_name: "Bianchi", role: "employee" };
const MARCO = { id: 1, first_name: "Marco", last_name: "Rossi", role: "warden" };

const savedHike = {
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2099-11-01T06:00:00.000Z",
  expectedReturnAt: "2099-11-01T16:00:00.000Z",
  createdAt: "2099-10-31T08:00:00.000Z",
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

let findUserByIdMock;

beforeEach(() => {
  mock.method(console, "error", () => {});
findUserByIdMock = mock.method(
    authRepository,
    "findUserById",
    async (id) => [ADA, GIULIA, MARCO].find((user) => user.id === id) ?? null,
  );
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
const wardenCookie = loginCookie({ id: 1, role: "warden" });

async function request(method, path, cookie, body) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}

void describe("GET /api/v1/predefined-hikes", () => {
  // Verifies a hiker gets 200 with the predefined hikes.
  void it("answers 200 with the predefined hikes", async () => {
    const predefined = [{ id: 1, destination: "Monviso summit", route: "Via the lake", passagePoints: [] }];
    mock.method(hikeRepository, "findAllPredefinedHikes", async () => predefined);

    const response = await request("GET", "/predefined-hikes", hikerCookie);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, predefined);
  });
});

void describe("POST /api/v1/hikes", () => {
  // Verifies a valid hike is registered for the logged-in hiker and answered with 201.
  void it("answers 201 with the registered hike", async () => {
    const createMock = mock.method(hikeRepository, "createHike", async () => ({ departureOk: true, noOverlap: true, hike: savedHike }));

    const response = await request("POST", "/hikes", hikerCookie, hikeBody);

    assert.equal(response.status, 201);
    assert.deepEqual(response.body, savedHike);
    assert.equal(createMock.mock.calls[0].arguments[0].hikerId, 12);
    assert.equal(createMock.mock.calls[0].arguments[0].departureAt, "2099-11-01T06:00:00.000Z");
  });

  // Verifies invalid input is answered with 400 INVALID_INPUT and nothing is saved.
  void it("answers 400 INVALID_INPUT for an invalid hike", async () => {
    const createMock = mock.method(hikeRepository, "createHike");

    const response = await request("POST", "/hikes", hikerCookie, { ...hikeBody, destination: "" });

    assert.equal(response.status, 400);
    assert.equal(response.body.error, "INVALID_INPUT");
    assert.equal(createMock.mock.callCount(), 0);
  });

  // Verifies a departure in the past is answered with 422 DEPARTURE_IN_PAST.
  void it("answers 422 DEPARTURE_IN_PAST for a departure in the past", async () => {
    mock.method(hikeRepository, "createHike", async () => ({ departureOk: false, noOverlap: true, hike: null }));

    const response = await request("POST", "/hikes", hikerCookie, hikeBody);

    assert.equal(response.status, 422);
    assert.equal(response.body.error, "DEPARTURE_IN_PAST");
  });

  // Verifies an overlapping hike is answered with 409 OVERLAPPING_HIKE.
  void it("answers 409 OVERLAPPING_HIKE for an overlapping hike", async () => {
    mock.method(hikeRepository, "createHike", async () => ({ departureOk: true, noOverlap: false, hike: null }));

    const response = await request("POST", "/hikes", hikerCookie, hikeBody);

    assert.equal(response.status, 409);
    assert.equal(response.body.error, "OVERLAPPING_HIKE");
  });
});

void describe("GET /api/v1/me/hikes", () => {
  // Verifies a hiker gets 200 with their own hikes.
  void it("answers 200 with the hikes of the logged-in hiker", async () => {
    const listMock = mock.method(hikeRepository, "findHikesByHikerId", async () => [savedHike]);

    const response = await request("GET", "/me/hikes", hikerCookie);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, [savedHike]);
    assert.deepEqual(listMock.mock.calls[0].arguments, [12]);
  });
});

void describe("hike endpoints access", () => {
  // Verifies the hike endpoints require a logged-in user.
  void it("answers 401 without a login", async () => {
    const response = await request("GET", "/me/hikes");

    assert.equal(response.status, 401);
    assert.equal(response.body.error, "NOT_AUTHENTICATED");
  });

  // Verifies staff cannot use the hike endpoints.
  void it("answers 403 FORBIDDEN_ROLE to staff", async () => {
    const response = await request("POST", "/hikes", employeeCookie, hikeBody);

    assert.equal(response.status, 403);
    assert.equal(response.body.error, "FORBIDDEN_ROLE");
  });
});

void describe("GET /api/v1/staff/hikes/active", () => {
  const activeHike = {
    id: 18,
    destination: "Monviso summit",
    route: "Via the Chiaretto lake",
    passagePoints: ["Chiaretto lake", "Viso Mozzo"],
    departureAt: "2026-11-01T06:00:00.000Z",
    expectedReturnAt: "2026-11-01T16:00:00.000Z",
    overdue: true,
    missing: false,
    partySize: 3,
    hiker: { id: 12, firstName: "Ada", lastName: "Lovelace", phone: "3331234567" },
  };

  // Verifies both staff roles get 200 with the active hikes.
  void it("answers 200 with the active hikes to employees and wardens", async () => {
    mock.method(hikeRepository, "findActiveHikes", async () => [activeHike]);

    for (const cookie of [employeeCookie, wardenCookie]) {
      const response = await request("GET", "/staff/hikes/active", cookie);

      assert.equal(response.status, 200);
      assert.deepEqual(response.body, [activeHike]);
    }
  });

  // Verifies an empty list is answered with 200 when no hiker is on a hike.
  void it("answers 200 with an empty list when there are no active hikes", async () => {
    mock.method(hikeRepository, "findActiveHikes", async () => []);

    const response = await request("GET", "/staff/hikes/active", employeeCookie);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, []);
  });

  // Verifies the list requires a logged-in user and the hikes are not read.
  void it("answers 401 NOT_AUTHENTICATED without a login", async () => {
    const findMock = mock.method(hikeRepository, "findActiveHikes", async () => [activeHike]);

    const response = await request("GET", "/staff/hikes/active");

    assert.equal(response.status, 401);
    assert.equal(response.body.error, "NOT_AUTHENTICATED");
    assert.equal(findMock.mock.callCount(), 0);
  });

  // Verifies hikers cannot see the active hikes of the other hikers.
  void it("answers 403 FORBIDDEN_ROLE to a hiker", async () => {
    const findMock = mock.method(hikeRepository, "findActiveHikes", async () => [activeHike]);

    const response = await request("GET", "/staff/hikes/active", hikerCookie);

    assert.equal(response.status, 403);
    assert.equal(response.body.error, "FORBIDDEN_ROLE");
    assert.equal(findMock.mock.callCount(), 0);
  });

  // Verifies staff with a temporary password must change it before seeing the list.
  void it("answers 403 PASSWORD_CHANGE_REQUIRED to staff with a temporary password", async () => {
    mock.method(authRepository, "findUserById", async () => ({ ...GIULIA, mustChangePassword: true }));
    const findMock = mock.method(hikeRepository, "findActiveHikes", async () => [activeHike]);

    const response = await request("GET", "/staff/hikes/active", employeeCookie);

    assert.equal(response.status, 403);
    assert.equal(response.body.error, "PASSWORD_CHANGE_REQUIRED");
    assert.equal(findMock.mock.callCount(), 0);
  });
});

void describe("POST /api/v1/hikes/:id/complete", () => {
  const completedHike = {
    ...savedHike,
    completedAt: "2099-11-01T15:20:00.000Z",
    status: "completed",
    overdue: false,
  };

  // Verifies a logged-in hiker gets 200 with the updated hike.
  void it("answers 200 with the completed hike", async () => {
    const completeMock = mock.method(hikeRepository, "completeHike", async () => ({
      found: true,
      hike: completedHike,
    }));

    const response = await request("POST", "/hikes/18/complete", hikerCookie);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, completedHike);
    assert.deepEqual(completeMock.mock.calls[0].arguments, [12, 18]);
  });

  // Verifies a non-integer hike id is rejected with 400 INVALID_INPUT.
  void it("answers 400 INVALID_INPUT for an invalid hike id", async () => {
    const completeMock = mock.method(hikeRepository, "completeHike");

    const response = await request("POST", "/hikes/not-a-number/complete", hikerCookie);

    assert.equal(response.status, 400);
    assert.equal(response.body.error, "INVALID_INPUT");
    assert.equal(completeMock.mock.callCount(), 0);
  });

  // Verifies an unknown hike or another hiker's hike is rejected with 404 HIKE_NOT_FOUND.
  void it("answers 404 HIKE_NOT_FOUND when the hike is not found", async () => {
    mock.method(hikeRepository, "completeHike", async () => ({ found: false, hike: null }));

    const response = await request("POST", "/hikes/18/complete", hikerCookie);

    assert.equal(response.status, 404);
    assert.equal(response.body.error, "HIKE_NOT_FOUND");
  });

  // Verifies a hike already completed or cancelled is rejected with 409 HIKE_ALREADY_COMPLETED.
  void it("answers 409 HIKE_ALREADY_COMPLETED when the hike was already completed", async () => {
    mock.method(hikeRepository, "completeHike", async () => ({ found: true, hike: null }));

    const response = await request("POST", "/hikes/18/complete", hikerCookie);

    assert.equal(response.status, 409);
    assert.equal(response.body.error, "HIKE_ALREADY_COMPLETED");
  });

  // Verifies unauthenticated requests are rejected with 401 NOT_AUTHENTICATED.
  void it("answers 401 NOT_AUTHENTICATED without a login", async () => {
    const response = await request("POST", "/hikes/18/complete");

    assert.equal(response.status, 401);
    assert.equal(response.body.error, "NOT_AUTHENTICATED");
  });

  // Verifies staff cannot complete hikes (403 FORBIDDEN_ROLE).
  void it("answers 403 FORBIDDEN_ROLE to staff", async () => {
    const response = await request("POST", "/hikes/18/complete", employeeCookie);

    assert.equal(response.status, 403);
    assert.equal(response.body.error, "FORBIDDEN_ROLE");
  });

  // Verifies a hiker with a temporary password must change it first (403 PASSWORD_CHANGE_REQUIRED).
  // Verifies a hiker with a temporary password must change it first (403 PASSWORD_CHANGE_REQUIRED).
  void it("answers 403 PASSWORD_CHANGE_REQUIRED when password change is pending", async () => {
    findUserByIdMock.mock.mockImplementation(async () => ({
      ...ADA,
      mustChangePassword: true,
    }));

    const response = await request("POST", "/hikes/18/complete", hikerCookie);

    assert.equal(response.status, 403);
    assert.equal(response.body.error, "PASSWORD_CHANGE_REQUIRED");
  });
});
