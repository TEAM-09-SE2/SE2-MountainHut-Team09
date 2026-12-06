import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import app from "../../../src/app.js";
import pool from "../../../src/database/connection.js";
import authRepository from "../../../src/database/auth.repository.js";
import { hashPassword } from "../../../src/utils/cryptoUtils.js";
import { apiBaseUrl, closeHttpServer } from "../../helpers/e2eServer.js";
import { insertBooking, insertSlot } from "../../helpers/testData.js";

//MH-09 POST /api/v1/slots/copy-week, controller + service through the HTTP API.
//All the slots of these tests are in 2088, a year no other test uses: a copy deletes
//every slot that starts in its target weeks, whoever created it.
const YEAR_START = "2088-01-01";
const YEAR_END = "2089-01-01";
const EMAIL_PATTERN = "copy-week-ctrl-%@example.com";
const TEST_JWT_SECRET = "copy-week-integration-test-secret";

//Mondays of June 2088 (summer time, UTC+2)
const WEEK_0 = "2088-06-07";
const WEEK_1 = "2088-06-14";
const WEEK_2 = "2088-06-21";

const originalJwtSecret = process.env.JWT_SECRET;
let server;
let copyWeekUrl;
const users = {};

async function clearSlots() {
  await pool.query(
    "DELETE FROM reservation WHERE slot_id IN (SELECT id FROM slot WHERE start_at >= $1 AND start_at < $2)",
    [YEAR_START, YEAR_END],
  );
  await pool.query("DELETE FROM slot WHERE start_at >= $1 AND start_at < $2", [YEAR_START, YEAR_END]);
}

async function createUser(role) {
  const { hash, salt } = hashPassword(`Pw-${randomUUID()}`);
  const user = await authRepository.createUser({
    email: `copy-week-ctrl-${randomUUID()}@example.com`,
    hash,
    salt,
    firstName: "Copy",
    lastName: "Week",
    role,
  });
  return user.id;
}

//The auth middleware reads the role from the database, so the token only needs the user id
const cookieFor = (userId) => `token=${jwt.sign({ id: userId }, TEST_JWT_SECRET)}`;

async function postCopyWeek(body, userId = users.employee) {
  const headers = { "content-type": "application/json" };
  if (userId) headers.cookie = cookieFor(userId);
  const response = await fetch(copyWeekUrl, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function countSlots() {
  const { rows } = await pool.query(
    "SELECT count(*)::int AS n FROM slot WHERE start_at >= $1 AND start_at < $2",
    [YEAR_START, YEAR_END],
  );
  return rows[0].n;
}

before(async () => {
  process.env.JWT_SECRET = TEST_JWT_SECRET;
  server = app.listen(0, "127.0.0.1");
  copyWeekUrl = `${await apiBaseUrl(server)}/slots/copy-week`;

  await clearSlots();
  await pool.query("DELETE FROM app_user WHERE email LIKE $1", [EMAIL_PATTERN]);
  users.employee = await createUser("employee");
  users.warden = await createUser("warden");
  users.hiker = await createUser("hiker");
});

beforeEach(async () => {
  await clearSlots();
});

after(async () => {
  await clearSlots();
  await pool.query("DELETE FROM app_user WHERE email LIKE $1", [EMAIL_PATTERN]);
  if (server) await closeHttpServer(server);
  await pool.end();
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
});

void describe("MH-09 POST /api/v1/slots/copy-week controller and service integration", () => {
  void describe("authentication and roles", () => {
    void it("answers 401 NOT_AUTHENTICATED without the token cookie", async () => {
      const { status, body } = await postCopyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 }, null);

      assert.equal(status, 401);
      assert.equal(body.error, "NOT_AUTHENTICATED");
    });

    void it("answers 403 FORBIDDEN_ROLE to a hiker and creates nothing", async () => {
      await insertSlot(users.employee, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });

      const { status, body } = await postCopyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 }, users.hiker);

      assert.equal(status, 403);
      assert.equal(body.error, "FORBIDDEN_ROLE");
      assert.equal(await countSlots(), 1);
    });

    for (const role of ["employee", "warden"]) {
      void it(`lets the ${role} role copy a week`, async () => {
        await insertSlot(users.employee, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });

        const { status } = await postCopyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 }, users[role]);

        assert.equal(status, 201);
      });
    }
  });

  void describe("success", () => {
    void it("answers 201 with the created slots ordered by start and the number of replaced slots", async () => {
      await insertSlot(users.employee, "2088-06-09T19:00:00+02:00", "2088-06-09T21:00:00+02:00", { 1: 6, 2: 4 });
      await insertSlot(users.employee, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });
      await insertSlot(users.employee, `${WEEK_1}T08:00:00+02:00`, `${WEEK_1}T09:00:00+02:00`, { 1: 2 });

      const { status, body } = await postCopyWeek({
        sourceWeekStart: WEEK_0,
        targetWeekStart: WEEK_1,
        weeks: 2,
        copyMenus: false,
      });

      assert.equal(status, 201);
      assert.equal(body.replacedSlots, 1);
      assert.deepEqual(
        body.createdSlots.map(({ startAt, endAt, totalSeats }) => ({ startAt, endAt, totalSeats })),
        [
          { startAt: "2088-06-14T10:00:00.000Z", endAt: "2088-06-14T11:00:00.000Z", totalSeats: 4 },
          { startAt: "2088-06-16T17:00:00.000Z", endAt: "2088-06-16T19:00:00.000Z", totalSeats: 10 },
          { startAt: "2088-06-21T10:00:00.000Z", endAt: "2088-06-21T11:00:00.000Z", totalSeats: 4 },
          { startAt: "2088-06-23T17:00:00.000Z", endAt: "2088-06-23T19:00:00.000Z", totalSeats: 10 },
        ],
      );
      for (const slot of body.createdSlots) assert.ok(Number.isInteger(slot.id));
    });

    void it("uses weeks = 1 by default", async () => {
      await insertSlot(users.employee, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });

      const { status, body } = await postCopyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 });

      assert.equal(status, 201);
      assert.equal(body.createdSlots.length, 1);
    });

    void it("makes the copies readable with GET /api/v1/slots/:id, with their tables", async () => {
      await insertSlot(users.employee, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4, 2: 6 });

      const { body } = await postCopyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 });
      const response = await fetch(copyWeekUrl.replace("copy-week", String(body.createdSlots[0].id)), {
        headers: { cookie: cookieFor(users.employee) },
      });
      const slot = await response.json();

      assert.equal(response.status, 200);
      assert.equal(slot.totalSeats, 10);
      assert.deepEqual(
        slot.tables.map(({ tableNumber, seats, freeSeats }) => ({ tableNumber, seats, freeSeats })),
        [
          { tableNumber: 1, seats: 4, freeSeats: 4 },
          { tableNumber: 2, seats: 6, freeSeats: 6 },
        ],
      );
    });
  });

  void describe("errors", () => {
    const invalidBodies = [
      { name: "a date that is not a Monday", body: { sourceWeekStart: "2088-06-08", targetWeekStart: WEEK_1 } },
      { name: "a missing targetWeekStart", body: { sourceWeekStart: WEEK_0 } },
      { name: "weeks = 13", body: { sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 13 } },
      { name: "a non-boolean copyMenus", body: { sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, copyMenus: "yes" } },
    ];

    for (const { name, body: requestBody } of invalidBodies) {
      void it(`answers 400 INVALID_INPUT for ${name}`, async () => {
        const { status, body } = await postCopyWeek(requestBody);

        assert.equal(status, 400);
        assert.equal(body.error, "INVALID_INPUT");
      });
    }

    void it("answers 400 INVALID_INPUT when the body is not valid JSON", async () => {
      const { status, body } = await postCopyWeek("{ not json");

      assert.equal(status, 400);
      assert.equal(body.error, "INVALID_INPUT");
    });

    void it("answers 404 NO_SLOTS_IN_SOURCE_WEEK when the source week is empty", async () => {
      const { status, body } = await postCopyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 });

      assert.equal(status, 404);
      assert.equal(body.error, "NO_SLOTS_IN_SOURCE_WEEK");
    });

    void it("answers 409 TARGET_WEEK_HAS_RESERVATIONS and keeps the booked slot", async () => {
      await insertSlot(users.employee, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });
      const bookedId = await insertSlot(users.employee, `${WEEK_1}T12:00:00+02:00`, `${WEEK_1}T13:00:00+02:00`, { 1: 4 });
      await insertBooking(users.hiker, bookedId, 2);

      const { status, body } = await postCopyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 });

      assert.equal(status, 409);
      assert.equal(body.error, "TARGET_WEEK_HAS_RESERVATIONS");
      assert.equal(await countSlots(), 2);
    });

    void it("answers 409 SLOT_OVERLAP when a copy overlaps a slot after the target weeks", async () => {
      await insertSlot(users.employee, "2088-06-13T23:00:00+02:00", `${WEEK_1}T01:00:00+02:00`, { 1: 4 });
      await insertSlot(users.employee, `${WEEK_2}T00:30:00+02:00`, `${WEEK_2}T01:30:00+02:00`, { 1: 4 });

      const { status, body } = await postCopyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 });

      assert.equal(status, 409);
      assert.equal(body.error, "SLOT_OVERLAP");
      assert.equal(await countSlots(), 2);
    });

    void it("answers 422 TARGET_WEEK_NOT_VALID when the target week includes the source week", async () => {
      const { status, body } = await postCopyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_0 });

      assert.equal(status, 422);
      assert.equal(body.error, "TARGET_WEEK_NOT_VALID");
    });

    void it("answers 422 TARGET_WEEK_NOT_VALID when the target week does not start after today", async () => {
      const { status, body } = await postCopyWeek({ sourceWeekStart: "2020-01-13", targetWeekStart: "2020-01-06" });

      assert.equal(status, 422);
      assert.equal(body.error, "TARGET_WEEK_NOT_VALID");
    });
  });
});
