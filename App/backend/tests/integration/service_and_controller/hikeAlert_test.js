import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import app from "../../../src/app.js";
import authRepository from "../../../src/database/auth.repository.js";
import hikeAlertRepository from "../../../src/database/hikeAlert.repository.js";

const originalJwtSecret = process.env.JWT_SECRET;
const testJwtSecret = "hike-alert-integration-test-secret";
const server = app.listen(0, "127.0.0.1");
let baseUrl;
let findAlertsMock;

const USERS = [
  { id: 3, role: "employee", mustChangePassword: false },
  { id: 5, role: "warden", mustChangePassword: false },
  { id: 12, role: "hiker", mustChangePassword: false },
  { id: 14, role: "employee", mustChangePassword: true },
];

const currentAlerts = [
  {
    id: 73,
    kind: "missing",
    hoursLate: 3,
    createdAt: "2099-11-01T19:00:20.000Z",
    hike: {
      id: 18,
      destination: "Monviso summit",
      route: "Via the Chiaretto lake",
      passagePoints: ["Chiaretto lake", "Viso Mozzo"],
      departureAt: "2099-11-01T06:00:00.000Z",
      expectedReturnAt: "2099-11-01T16:00:00.000Z",
      partySize: 3,
      hiker: { id: 4, firstName: "Anna", lastName: "Neri", phone: "3331234567" },
    },
  },
  {
    id: 75,
    kind: "returned",
    hoursLate: null,
    createdAt: "2099-11-01T19:31:05.000Z",
    hike: {
      id: 21,
      destination: "Rifugio Quintino Sella",
      route: "Via the Viso lakes",
      passagePoints: [],
      departureAt: "2099-11-01T07:00:00.000Z",
      expectedReturnAt: "2099-11-01T15:00:00.000Z",
      completedAt: "2099-11-01T19:30:40.000Z",
      partySize: 1,
      hiker: { id: 9, firstName: "Paolo", lastName: "Conti", phone: "3401234567" },
    },
  },
];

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
  mock.method(authRepository, "findUserById", async (id) => USERS.find((user) => user.id === id) ?? null);
  findAlertsMock = mock.method(hikeAlertRepository, "findCurrentAlerts", async () => currentAlerts);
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

const cookieFor = (id, role, secret = testJwtSecret) =>
  `token=${jwt.sign({ id, email: `${role}@example.com`, role }, secret, { expiresIn: "1d" })}`;

const employeeCookie = cookieFor(3, "employee");
const wardenCookie = cookieFor(5, "warden");
const hikerCookie = cookieFor(12, "hiker");

async function getAlerts(cookie, query = "") {
  const headers = cookie ? { cookie } : {};
  const response = await fetch(`${baseUrl}/staff/hike-alerts${query}`, { headers });
  assert.match(response.headers.get("content-type"), /^application\/json/);
  return { status: response.status, body: await response.json() };
}

void describe("GET /api/v1/staff/hike-alerts (MH-24)", () => {
  // Verifies an employee gets 200 with the current alerts, missing and returned, as the repository gives them.
  void it("answers 200 with the current alerts for an employee", async () => {
    const response = await getAlerts(employeeCookie);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, currentAlerts);
    assert.equal(findAlertsMock.mock.callCount(), 1);
  });

  // Verifies a warden gets the same alerts.
  void it("answers 200 with the current alerts for a warden", async () => {
    const response = await getAlerts(wardenCookie);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, currentAlerts);
  });

  // Verifies an empty list is returned when there are no alerts.
  void it("answers 200 with an empty list when there are no alerts", async () => {
    findAlertsMock.mock.mockImplementation(async () => []);

    const response = await getAlerts(employeeCookie);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, []);
  });

  // Verifies query parameters are ignored, since the API takes none.
  void it("ignores query parameters", async () => {
    const response = await getAlerts(employeeCookie, "?kind=returned&limit=1");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, currentAlerts);
  });

  // Verifies a request without a session gets 401 NOT_AUTHENTICATED and reads no alerts.
  void it("answers 401 NOT_AUTHENTICATED without a session", async () => {
    const response = await getAlerts(null);

    assert.equal(response.status, 401);
    assert.equal(response.body.error, "NOT_AUTHENTICATED");
    assert.equal(findAlertsMock.mock.callCount(), 0);
  });

  // Verifies a token signed with another secret gets 401 NOT_AUTHENTICATED.
  void it("answers 401 NOT_AUTHENTICATED with an invalid token", async () => {
    const response = await getAlerts(cookieFor(3, "employee", "another-secret"));

    assert.equal(response.status, 401);
    assert.equal(response.body.error, "NOT_AUTHENTICATED");
    assert.equal(findAlertsMock.mock.callCount(), 0);
  });

  // Verifies a token of a user who no longer exists gets 401 NOT_AUTHENTICATED.
  void it("answers 401 NOT_AUTHENTICATED when the user no longer exists", async () => {
    const response = await getAlerts(cookieFor(99, "employee"));

    assert.equal(response.status, 401);
    assert.equal(response.body.error, "NOT_AUTHENTICATED");
    assert.equal(findAlertsMock.mock.callCount(), 0);
  });

  // Verifies a hiker gets 403 FORBIDDEN_ROLE, because hikers do not receive alerts.
  void it("answers 403 FORBIDDEN_ROLE to a hiker", async () => {
    const response = await getAlerts(hikerCookie);

    assert.equal(response.status, 403);
    assert.equal(response.body.error, "FORBIDDEN_ROLE");
    assert.equal(findAlertsMock.mock.callCount(), 0);
  });

  // Verifies the role is read from the database, not from the token: a hiker with a staff token is refused.
  void it("answers 403 FORBIDDEN_ROLE when the token claims a staff role the user does not have", async () => {
    const response = await getAlerts(cookieFor(12, "warden"));

    assert.equal(response.status, 403);
    assert.equal(response.body.error, "FORBIDDEN_ROLE");
  });

  // Verifies staff with a temporary password get 403 PASSWORD_CHANGE_REQUIRED.
  void it("answers 403 PASSWORD_CHANGE_REQUIRED to staff who must change the temporary password", async () => {
    const response = await getAlerts(cookieFor(14, "employee"));

    assert.equal(response.status, 403);
    assert.equal(response.body.error, "PASSWORD_CHANGE_REQUIRED");
    assert.equal(findAlertsMock.mock.callCount(), 0);
  });

  // Verifies a database failure becomes 500 INTERNAL_ERROR without details.
  void it("answers 500 INTERNAL_ERROR when the alerts cannot be read", async () => {
    findAlertsMock.mock.mockImplementation(async () => {
      throw new Error("connection refused");
    });

    const response = await getAlerts(employeeCookie);

    assert.equal(response.status, 500);
    assert.deepEqual(response.body, { error: "INTERNAL_ERROR", message: "An unexpected server error occurred." });
  });

  // Verifies only GET is defined for the alerts.
  void it("does not accept POST", async () => {
    const response = await fetch(`${baseUrl}/staff/hike-alerts`, { method: "POST", headers: { cookie: employeeCookie } });

    assert.equal(response.status, 404);
    assert.equal(findAlertsMock.mock.callCount(), 0);
  });
});
