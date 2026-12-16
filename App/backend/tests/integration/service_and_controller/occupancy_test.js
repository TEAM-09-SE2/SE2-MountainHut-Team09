import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import app from "../../../src/app.js";
import authRepository from "../../../src/database/auth.repository.js";
import occupancyRepository from "../../../src/database/occupancy.repository.js";

const originalJwtSecret = process.env.JWT_SECRET;
const testJwtSecret = "occupancy-integration-test-secret";
const server = app.listen(0, "127.0.0.1");
let baseUrl;

// Users known to the stubbed auth lookup; user 5 still has a temporary password.
const users = {
  2: { role: "employee", mustChangePassword: false },
  3: { role: "warden", mustChangePassword: false },
  4: { role: "hiker", mustChangePassword: false },
  5: { role: "employee", mustChangePassword: true },
};

// Rows as the occupancy query returns them: one per table, pg gives TIMESTAMPTZ columns as Date.
const tableRow = (fields = {}) => ({
  id: 7,
  start_at: new Date("2026-11-02T11:00:00.000Z"),
  end_at: new Date("2026-11-02T12:00:00.000Z"),
  reservation_count: 2,
  table_number: 1,
  seats: 4,
  free_seats: 0,
  ...fields,
});

before(async () => {
  process.env.JWT_SECRET = testJwtSecret;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.once("listening", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/staff/occupancy`;
});

beforeEach(() => {
  mock.method(authRepository, "findUserById", async (id) => (users[id] ? { id, ...users[id] } : null));
  // The error handler logs every failed request; silence it so the expected 4xx/5xx do not clutter the output.
  mock.method(console, "error", () => {});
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

const loginCookie = (id) => `token=${jwt.sign({ id }, testJwtSecret, { expiresIn: "1d" })}`;

async function getOccupancy(query, { cookie = loginCookie(2) } = {}) {
  const response = await fetch(`${baseUrl}${query}`, { headers: cookie ? { cookie } : {} });
  return { status: response.status, body: await response.json() };
}

const stubRows = (rows) => mock.method(occupancyRepository, "findOccupancyRows", async () => rows);

void describe("occupancy controller and service integration", () => {
  // Verifies the service groups the table rows of the repository into the documented JSON returned by the controller.
  void it("returns 200 with the slots grouped from the table rows and their totals", async () => {
    stubRows([
      tableRow({ table_number: 1, seats: 4, free_seats: 0 }),
      tableRow({ table_number: 2, seats: 6, free_seats: 3 }),
      tableRow({
        id: 8,
        start_at: new Date("2026-11-02T18:00:00.000Z"),
        end_at: new Date("2026-11-02T19:30:00.000Z"),
        reservation_count: 0,
        table_number: 1,
        seats: 8,
        free_seats: 8,
      }),
    ]);

    const { status, body } = await getOccupancy("?from=2026-11-02&to=2026-11-08");

    assert.equal(status, 200);
    assert.deepEqual(body, [
      {
        id: 7,
        startAt: "2026-11-02T11:00:00.000Z",
        endAt: "2026-11-02T12:00:00.000Z",
        totalSeats: 10,
        bookedSeats: 7,
        freeSeats: 3,
        reservationCount: 2,
        tables: [
          { tableNumber: 1, seats: 4, bookedSeats: 4, freeSeats: 0 },
          { tableNumber: 2, seats: 6, bookedSeats: 3, freeSeats: 3 },
        ],
      },
      {
        id: 8,
        startAt: "2026-11-02T18:00:00.000Z",
        endAt: "2026-11-02T19:30:00.000Z",
        totalSeats: 8,
        bookedSeats: 0,
        freeSeats: 8,
        reservationCount: 0,
        tables: [{ tableNumber: 1, seats: 8, bookedSeats: 0, freeSeats: 8 }],
      },
    ]);
  });

  // Verifies the validated query strings reach the repository unchanged, as hut-local day strings.
  void it("passes from and to to the repository unchanged", async () => {
    const repositoryMock = stubRows([]);

    await getOccupancy("?from=2026-11-02&to=2026-11-08");

    assert.deepEqual(repositoryMock.mock.calls[0].arguments, ["2026-11-02", "2026-11-08"]);
  });

  // Verifies a slot that comes back with NULL table columns is returned with zero totals and no tables.
  void it("returns a slot without tables with zero seats and an empty table list", async () => {
    stubRows([tableRow({ reservation_count: 0, table_number: null, seats: null, free_seats: null })]);

    const { body } = await getOccupancy("?from=2026-11-02&to=2026-11-02");

    assert.deepEqual(
      { totalSeats: body[0].totalSeats, bookedSeats: body[0].bookedSeats, freeSeats: body[0].freeSeats, tables: body[0].tables },
      { totalSeats: 0, bookedSeats: 0, freeSeats: 0, tables: [] },
    );
  });

  // Verifies an empty result of the repository is a 200 with an empty list, not a 404.
  void it("returns 200 with an empty list when the period has no slots", async () => {
    stubRows([]);

    const { status, body } = await getOccupancy("?from=2026-11-02&to=2026-11-02");

    assert.equal(status, 200);
    assert.deepEqual(body, []);
  });

  // Verifies both staff roles pass the role check of the route.
  void it("allows employees and wardens", async () => {
    stubRows([]);

    const employee = await getOccupancy("?from=2026-11-02&to=2026-11-02", { cookie: loginCookie(2) });
    const warden = await getOccupancy("?from=2026-11-02&to=2026-11-02", { cookie: loginCookie(3) });

    assert.deepEqual([employee.status, warden.status], [200, 200]);
  });

  // Verifies the longest allowed period (31 days, to - from = 30) is accepted, across a month end.
  void it("accepts a period of exactly 31 days", async () => {
    const repositoryMock = stubRows([]);

    const { status } = await getOccupancy("?from=2026-03-15&to=2026-04-14");

    assert.equal(status, 200);
    assert.equal(repositoryMock.mock.callCount(), 1);
  });

  // Verifies every invalid period answers 400 INVALID_INPUT through the error handler, before the repository is read.
  void it("answers 400 INVALID_INPUT for an invalid period without reading the database", async () => {
    const repositoryMock = stubRows([]);
    const invalidQueries = [
      "",                                       // both missing
      "?from=2026-11-02",                       // to missing
      "?to=2026-11-02",                         // from missing
      "?from=02-11-2026&to=2026-11-08",         // wrong format
      "?from=2026-11-02T00:00&to=2026-11-08",   // time not allowed
      "?from=2026-02-30&to=2026-03-01",         // not a calendar day
      "?from=0000-01-01&to=0000-01-02",         // year PostgreSQL rejects
      "?from=2026-11-08&to=2026-11-02",         // to before from
      "?from=2026-03-15&to=2026-04-15",         // 32 days
      "?from=2026-11-02&from=2026-11-03&to=2026-11-08", // repeated parameter
    ];

    for (const query of invalidQueries) {
      const { status, body } = await getOccupancy(query);

      assert.equal(status, 400, query);
      assert.equal(body.error, "INVALID_INPUT", query);
    }
    assert.equal(repositoryMock.mock.callCount(), 0);
  });

  // Verifies the request is refused without a valid session, before the controller reads the database.
  void it("answers 401 NOT_AUTHENTICATED without a cookie or with an invalid token", async () => {
    const repositoryMock = stubRows([]);

    const anonymous = await getOccupancy("?from=2026-11-02&to=2026-11-02", { cookie: null });
    const forged = await getOccupancy("?from=2026-11-02&to=2026-11-02", { cookie: `token=${jwt.sign({ id: 2 }, "wrong-secret")}` });

    assert.deepEqual([anonymous.status, anonymous.body.error], [401, "NOT_AUTHENTICATED"]);
    assert.deepEqual([forged.status, forged.body.error], [401, "NOT_AUTHENTICATED"]);
    assert.equal(repositoryMock.mock.callCount(), 0);
  });

  // Verifies hikers are refused with 403 FORBIDDEN_ROLE.
  void it("answers 403 FORBIDDEN_ROLE for hikers", async () => {
    const repositoryMock = stubRows([]);

    const { status, body } = await getOccupancy("?from=2026-11-02&to=2026-11-02", { cookie: loginCookie(4) });

    assert.deepEqual([status, body.error], [403, "FORBIDDEN_ROLE"]);
    assert.equal(repositoryMock.mock.callCount(), 0);
  });

  // Verifies staff with a temporary password must change it before seeing the occupancy.
  void it("answers 403 PASSWORD_CHANGE_REQUIRED for staff with a temporary password", async () => {
    const repositoryMock = stubRows([]);

    const { status, body } = await getOccupancy("?from=2026-11-02&to=2026-11-02", { cookie: loginCookie(5) });

    assert.deepEqual([status, body.error], [403, "PASSWORD_CHANGE_REQUIRED"]);
    assert.equal(repositoryMock.mock.callCount(), 0);
  });

  // Verifies a repository failure propagates through the service and becomes a generic 500.
  void it("answers 500 INTERNAL_ERROR when the occupancy cannot be read", async () => {
    mock.method(occupancyRepository, "findOccupancyRows", async () => { throw new Error("connection terminated"); });

    const { status, body } = await getOccupancy("?from=2026-11-02&to=2026-11-02");

    assert.deepEqual([status, body.error], [500, "INTERNAL_ERROR"]);
  });
});
