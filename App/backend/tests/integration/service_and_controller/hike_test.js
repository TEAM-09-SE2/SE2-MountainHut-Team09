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

beforeEach(() => {
  mock.method(console, "error", () => {});
  mock.method(authRepository, "findUserById", async (id) => [ADA, GIULIA].find((user) => user.id === id) ?? null);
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
