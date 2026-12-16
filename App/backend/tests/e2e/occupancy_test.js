import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

import app from "../../src/app.js";
import pool from "../../src/database/connection.js";
import { hashPassword } from "../../src/utils/cryptoUtils.js";

import { createSmtpCapture } from "../helpers/smtpCapture.js";
import { apiBaseUrl, closeHttpServer, listen, loginCookie, restoreEnv, saveEnv } from "../helpers/e2eServer.js";
import { insertBooking, insertSlot, purgeTestUsers } from "../helpers/testData.js";

// Every slot of this file is in 2076 (future) or 2011 (past): no other test file uses
// these years, so the occupancy of a period only contains the slots created here.
const TEST_EMAIL_PATTERN = "occupancy-e2e-%";
const TEMPORARY_LAST_NAME = "OccupancyE2ETemporary";
const PASSWORD = "password123";
const NEW_PASSWORD = `Pw-${randomUUID()}`;
const DEFAULT_TABLES = Object.freeze({ 1: 4 });
const JWT_SECRET = "occupancy-e2e-test-secret";
const MAIL_FROM = "Mountain Hut <noreply@mountainhut.local>";
const originalEnv = saveEnv();
const server = app.listen(0, "127.0.0.1");
const { server: smtpServer, inbox } = createSmtpCapture();
let baseUrl;
let giulia;
let marco;
let ada;
let grace;

async function createUser(role, firstName, lastName, mustChangePassword = false) {
  const email = `occupancy-e2e-${randomUUID()}@example.com`;
  const { salt, hash } = hashPassword(PASSWORD);
  const { rows: [user] } = await pool.query(
    `INSERT INTO app_user (email, password_hash, salt, first_name, last_name, role, must_change_password)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [email, hash, salt, firstName, lastName, role, mustChangePassword],
  );
  const cookie = await loginCookie(baseUrl, email, PASSWORD);
  return { id: user.id, email, role, cookie };
}

// Deletes the slots created by the test users with their tables and bookings,
// and the temporary hikers created by staff bookings. Test users are kept.
async function purgeSlotsAndBookings() {
  const testUsers = "SELECT id FROM app_user WHERE email LIKE $1";
  const testSlots = `SELECT id FROM slot WHERE created_by IN (${testUsers})`;
  await pool.query(`DELETE FROM reservation WHERE slot_id IN (${testSlots})`, [TEST_EMAIL_PATTERN]);
  await pool.query(`DELETE FROM slot WHERE created_by IN (${testUsers})`, [TEST_EMAIL_PATTERN]);
  await pool.query("DELETE FROM app_user WHERE last_name = $1", [TEMPORARY_LAST_NAME]);
}

// Creates a slot (tables as { tableNumber: seats }) and returns it in the format of the occupancy API.
async function createSlot(startAt, endAt, seatsByTable = DEFAULT_TABLES) {
  const id = await insertSlot(giulia.id, startAt, endAt, seatsByTable);
  return { id, startAt: new Date(startAt).toISOString(), endAt: new Date(endAt).toISOString() };
}

async function request(method, path, user, body, cookie = user?.cookie) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 204) return { status: 204 };
  assert.match(response.headers.get("content-type"), /^application\/json/, `${method} ${path} must answer with JSON`);
  return { status: response.status, body: await response.json() };
}

const occupancyQuery = (user, query, cookie) => request("GET", `/staff/occupancy?${query}`, user, undefined, cookie);
const occupancy = (user, from, to) => occupancyQuery(user, `from=${from}&to=${to}`);
const book = (hiker, body) => request("POST", "/reservations", hiker, body);
const staffBook = (staff, body) => request("POST", "/staff/reservations", staff, body);
const cancelOwn = (hiker, id) => request("POST", `/reservations/${id}/cancel`, hiker);

// Booked and free seats of each table, computed independently from the persisted
// reservation_seat rows of confirmed bookings (not from the slot_table_free view).
async function persistedTables(slotId) {
  const { rows } = await pool.query(
    `SELECT st.table_number AS "tableNumber", st.seats,
            COALESCE(SUM(rs.seats) FILTER (WHERE r.status = 'confirmed'), 0)::int AS "bookedSeats"
     FROM slot_table st
     LEFT JOIN reservation_seat rs ON rs.slot_table_id = st.id
     LEFT JOIN reservation r ON r.id = rs.reservation_id
     WHERE st.slot_id = $1
     GROUP BY st.id
     ORDER BY st.table_number`,
    [slotId],
  );
  return rows.map((row) => ({ ...row, freeSeats: row.seats - row.bookedSeats }));
}

// Everything the occupancy API could change for a slot: the slot, its tables, its bookings and their seats.
async function slotSnapshot(slotId) {
  const query = async (sql) => (await pool.query(sql, [slotId])).rows;
  return {
    slot: await query("SELECT id, start_at, end_at, menu FROM slot WHERE id = $1"),
    tables: await query("SELECT id, table_number, seats FROM slot_table WHERE slot_id = $1 ORDER BY id"),
    reservations: await query("SELECT id, status, party_size, cancelled_at, cancelled_by FROM reservation WHERE slot_id = $1 ORDER BY id"),
    seats: await query("SELECT reservation_id, slot_table_id, seats FROM reservation_seat WHERE slot_id = $1 ORDER BY reservation_id, slot_table_id"),
  };
}

const assertError = (response, status, code) => {
  assert.equal(response.status, status);
  assert.deepEqual(Object.keys(response.body).sort((a, b) => a.localeCompare(b)), ["error", "message"]);
  assert.equal(response.body.error, code);
  assert.equal(typeof response.body.message, "string");
};

before(async () => {
  baseUrl = await apiBaseUrl(server);
  const smtpPort = await listen(smtpServer);
  Object.assign(process.env, { JWT_SECRET, SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtpPort), SMTP_SECURE: "false", SMTP_USER: "", SMTP_PASSWORD: "", MAIL_FROM });

  await purgeTestUsers(TEST_EMAIL_PATTERN, TEMPORARY_LAST_NAME);
  giulia = await createUser("employee", "Giulia", "Bianchi");
  marco = await createUser("warden", "Marco", "Rossi");
  ada = await createUser("hiker", "Ada", "Lovelace");
  grace = await createUser("hiker", "Grace", "Hopper");
});

beforeEach(() => {
  // Booking confirmations are sent to the fake SMTP server; keep unrelated logs quiet.
  mock.method(console, "error", () => {});
});

afterEach(async () => {
  mock.reset();
  await purgeSlotsAndBookings();
});

after(async () => {
  try {
    await purgeTestUsers(TEST_EMAIL_PATTERN, TEMPORARY_LAST_NAME);
  } finally {
    await closeHttpServer(server);
    await new Promise((resolve) => smtpServer.close(resolve));
    await pool.end();
    restoreEnv(originalEnv);
  }
});

void describe("Monitor occupancy end to end", () => {
  // Verifies an employee sees the booked and free seats of a slot, per slot and per table, after a web booking and a staff booking.
  void it("shows an employee the booked and free seats of a slot booked online and by staff", async () => {
    const lunch = await createSlot("2076-02-10T11:00:00Z", "2076-02-10T13:00:00Z", { 1: 4, 2: 6, 3: 2 });
    // The smallest table that fits takes each party: 4 people at table 1, then 3 people at table 2.
    const online = await book(ada, { slotId: lunch.id, partySize: 4 });
    const byStaff = await staffBook(giulia, { slotId: lunch.id, partySize: 3, temporaryHiker: { firstName: "Luca", lastName: TEMPORARY_LAST_NAME } });
    assert.equal(online.status, 201, "the web booking must be created");
    assert.equal(byStaff.status, 201, "the staff booking must be created");

    const response = await occupancy(giulia, "2076-02-10", "2076-02-10");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, [{
      ...lunch,
      totalSeats: 12,
      bookedSeats: 7,
      freeSeats: 5,
      reservationCount: 2,
      tables: [
        { tableNumber: 1, seats: 4, bookedSeats: 4, freeSeats: 0 },
        { tableNumber: 2, seats: 6, bookedSeats: 3, freeSeats: 3 },
        { tableNumber: 3, seats: 2, bookedSeats: 0, freeSeats: 2 },
      ],
    }]);
    assert.deepEqual(response.body[0].tables, await persistedTables(lunch.id), "the tables must match the persisted seats");
  });

  // Verifies the seats of a booking cancelled by its hiker are free again and the booking is no longer counted.
  void it("frees the seats of a cancelled booking", async () => {
    const dinner = await createSlot("2076-02-11T18:00:00Z", "2076-02-11T20:00:00Z", { 1: 4, 2: 6 });
    const cancelled = await book(ada, { slotId: dinner.id, partySize: 2 });
    await book(grace, { slotId: dinner.id, partySize: 5 });
    assert.equal((await occupancy(giulia, "2076-02-11", "2076-02-11")).body[0].bookedSeats, 7);

    assert.equal((await cancelOwn(ada, cancelled.body.id)).status, 200);
    const response = await occupancy(giulia, "2076-02-11", "2076-02-11");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, [{
      ...dinner,
      totalSeats: 10,
      bookedSeats: 5,
      freeSeats: 5,
      reservationCount: 1,
      tables: [
        { tableNumber: 1, seats: 4, bookedSeats: 0, freeSeats: 4 },
        { tableNumber: 2, seats: 6, bookedSeats: 5, freeSeats: 1 },
      ],
    }]);
    assert.deepEqual(response.body[0].tables, await persistedTables(dinner.id));
  });

  // Verifies a warden is allowed too and reads exactly what an employee reads.
  void it("lets a warden read the same occupancy as an employee", async () => {
    const slot = await createSlot("2076-02-12T11:00:00Z", "2076-02-12T13:00:00Z", { 1: 6 });
    await insertBooking(ada.id, slot.id, 2);

    const byWarden = await occupancy(marco, "2076-02-12", "2076-02-12");
    const byEmployee = await occupancy(giulia, "2076-02-12", "2076-02-12");

    assert.equal(byWarden.status, 200);
    assert.equal(byWarden.body.length, 1);
    assert.equal(byWarden.body[0].bookedSeats, 2);
    assert.deepEqual(byWarden.body, byEmployee.body);
  });

  // Verifies past slots are listed with the numbers of their current bookings.
  void it("includes past slots with the bookings they have now", async () => {
    const past = await createSlot("2011-07-05T10:00:00Z", "2011-07-05T12:00:00Z", { 1: 6, 2: 4 });
    await insertBooking(ada.id, past.id, 2);
    await insertBooking(grace.id, past.id, 3);

    const response = await occupancy(giulia, "2011-07-05", "2011-07-05");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, [{
      ...past,
      totalSeats: 10,
      bookedSeats: 5,
      freeSeats: 5,
      reservationCount: 2,
      tables: [
        { tableNumber: 1, seats: 6, bookedSeats: 5, freeSeats: 1 },
        { tableNumber: 2, seats: 4, bookedSeats: 0, freeSeats: 4 },
      ],
    }]);
  });

  // Verifies a slot belongs to the day it starts in Europe/Rome, also on the 23-hour day when daylight saving time starts (2076-03-29).
  void it("assigns each slot to the day it starts in hut local time, also when daylight saving time starts", async () => {
    const saturdayLate = await createSlot("2076-03-28T22:30:00Z", "2076-03-28T23:00:00Z"); // Sat 28, 23:30 in Rome
    const sundayEarly = await createSlot("2076-03-28T23:30:00Z", "2076-03-29T00:30:00Z"); // Sun 29, 00:30 in Rome
    const sundayLate = await createSlot("2076-03-29T21:30:00Z", "2076-03-29T21:50:00Z"); // Sun 29, 23:30 in Rome
    const mondayEarly = await createSlot("2076-03-29T22:30:00Z", "2076-03-29T23:30:00Z"); // Mon 30, 00:30 in Rome
    const idsOn = async (day) => (await occupancy(giulia, day, day)).body.map(({ id }) => id);

    assert.deepEqual(await idsOn("2076-03-28"), [saturdayLate.id]);
    assert.deepEqual(await idsOn("2076-03-29"), [sundayEarly.id, sundayLate.id]);
    assert.deepEqual(await idsOn("2076-03-30"), [mondayEarly.id]);
  });

  // Verifies slots are ordered by start and then by id, and the tables of a slot by table number.
  void it("orders slots by start time and id, and tables by table number", async () => {
    const later = await createSlot("2076-04-07T11:00:00Z", "2076-04-07T13:00:00Z");
    const first = await createSlot("2076-04-06T11:00:00Z", "2076-04-06T13:00:00Z", {});
    const second = await createSlot("2076-04-06T11:00:00Z", "2076-04-06T12:00:00Z");
    // Insert the tables of the first slot in reverse order, so the response order comes from the API.
    await pool.query("INSERT INTO slot_table (slot_id, table_number, seats) VALUES ($1, 3, 2), ($1, 1, 4), ($1, 2, 6)", [first.id]);

    const response = await occupancy(giulia, "2076-04-06", "2076-04-07");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.map(({ id }) => id), [first.id, second.id, later.id]);
    assert.deepEqual(response.body[0].tables.map(({ tableNumber }) => tableNumber), [1, 2, 3]);
  });

  // Verifies the longest allowed period (31 days) is accepted and both of its ends are included.
  void it("accepts a period of 31 days and includes the slots of its first and last day", async () => {
    const firstDay = await createSlot("2076-05-01T06:00:00Z", "2076-05-01T08:00:00Z");
    const lastDay = await createSlot("2076-05-31T18:00:00Z", "2076-05-31T20:00:00Z");
    await createSlot("2076-06-01T06:00:00Z", "2076-06-01T08:00:00Z");

    const response = await occupancy(giulia, "2076-05-01", "2076-05-31");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.map(({ id }) => id), [firstDay.id, lastDay.id]);
  });

  // Verifies a period without slots returns 200 with an empty list.
  void it("returns an empty list for a period without slots", async () => {
    const response = await occupancy(giulia, "2076-08-01", "2076-08-07");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, []);
  });

  // Verifies reading the occupancy is read-only: repeated reads give the same numbers and change no slot, booking or seat, and send no email.
  void it("reads the occupancy without changing slots or bookings and without sending emails", async () => {
    const slot = await createSlot("2076-09-15T11:00:00Z", "2076-09-15T13:00:00Z", { 1: 4, 2: 4 });
    await insertBooking(ada.id, slot.id, 3);
    const snapshotBefore = await slotSnapshot(slot.id);
    const emailsBefore = inbox.length;

    const firstRead = await occupancy(giulia, "2076-09-15", "2076-09-15");
    const secondRead = await occupancy(marco, "2076-09-15", "2076-09-15");

    assert.equal(firstRead.status, 200);
    assert.deepEqual(secondRead.body, firstRead.body);
    assert.deepEqual(await slotSnapshot(slot.id), snapshotBefore, "the slot, its tables and bookings must be unchanged");
    assert.equal(inbox.length, emailsBefore, "reading the occupancy must not send emails");
  });

  // Verifies every invalid period is rejected with 400 INVALID_INPUT.
  void it("rejects a missing, malformed, reversed or too long period with 400 INVALID_INPUT", async () => {
    const invalidQueries = [
      "",                                            // both missing
      "from=2076-01-01",                             // to missing
      "to=2076-01-01",                               // from missing
      "from=2076-1-01&to=2076-01-02",                // wrong format
      "from=01/01/2076&to=2076-01-02",               // wrong format
      "from=2076-02-30&to=2076-03-01",               // not a calendar day
      "from=0000-01-01&to=0000-01-02",               // year not accepted by PostgreSQL
      "from=2076-01-10&to=2076-01-09",               // to before from
      "from=2076-05-01&to=2076-06-01",               // 32 days
      "from=2076-01-01&from=2076-01-02&to=2076-01-03", // repeated parameter
    ];

    const responses = await Promise.all(invalidQueries.map((query) => occupancyQuery(giulia, query)));

    responses.forEach((response, index) => {
      assert.equal(response.status, 400, `query "${invalidQueries[index]}" must be rejected`);
      assertError(response, 400, "INVALID_INPUT");
    });
  });

  // Verifies visitors and invalid sessions get 401 NOT_AUTHENTICATED.
  void it("rejects visitors and invalid sessions with 401 NOT_AUTHENTICATED", async () => {
    const forgedToken = jwt.sign({ id: giulia.id }, "not-the-server-secret");
    const expiredToken = jwt.sign({ id: giulia.id }, JWT_SECRET, { expiresIn: -10 });

    const responses = [
      await occupancyQuery(null, "from=2076-02-10&to=2076-02-10"),
      await occupancyQuery(null, "from=2076-02-10&to=2076-02-10", `token=${forgedToken}`),
      await occupancyQuery(null, "from=2076-02-10&to=2076-02-10", `token=${expiredToken}`),
      await occupancyQuery(null, "from=2076-02-10&to=2076-02-10", "token=not-a-jwt"),
    ];

    for (const response of responses) assertError(response, 401, "NOT_AUTHENTICATED");
  });

  // Verifies a hiker cannot read the occupancy, even of a slot they booked.
  void it("forbids hikers with 403 FORBIDDEN_ROLE", async () => {
    const slot = await createSlot("2076-02-13T11:00:00Z", "2076-02-13T13:00:00Z");
    await insertBooking(ada.id, slot.id, 2);

    assertError(await occupancy(ada, "2076-02-13", "2076-02-13"), 403, "FORBIDDEN_ROLE");
  });

  // Verifies a new employee must change the temporary password before reading the occupancy, and can read it afterwards.
  void it("asks a new employee to change the temporary password before reading the occupancy", async () => {
    const slot = await createSlot("2076-02-14T11:00:00Z", "2076-02-14T13:00:00Z");
    const newcomer = await createUser("employee", "Luca", "Verdi", true);

    assertError(await occupancy(newcomer, "2076-02-14", "2076-02-14"), 403, "PASSWORD_CHANGE_REQUIRED");

    const changed = await request("PUT", "/auth/password", newcomer, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    assert.equal(changed.status, 204);
    const response = await occupancy(newcomer, "2076-02-14", "2076-02-14");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.map(({ id }) => id), [slot.id]);
  });
});
