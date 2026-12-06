import { after, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import app from "../../src/app.js";
import pool from "../../src/database/connection.js";
import authRepository from "../../src/database/auth.repository.js";
import emailSender from "../../src/emails/emailSender.js";
import { hashPassword } from "../../src/utils/cryptoUtils.js";
import { apiBaseUrl, closeHttpServer, loginCookie } from "../helpers/e2eServer.js";

//MH-09 end-to-end: staff and hikers use only the HTTP API, with a real login.
//All the slots of these tests are in 2087, a year no other test uses: a copy deletes
//every slot that starts in its target weeks, whoever created it.
const YEAR_START = "2087-01-01";
const YEAR_END = "2088-01-01";
const EMAIL_PATTERN = "copy-week-e2e-%@example.com";
//Random for every run, so no credential is written in the code
const PASSWORD = `Pw-${randomUUID()}`;

//Mondays of June 2087 (summer time, UTC+2)
const WEEK_0 = "2087-06-02";
const WEEK_1 = "2087-06-09";
const WEEK_2 = "2087-06-16";
const WEEK_3 = "2087-06-23";

const originalJwtSecret = process.env.JWT_SECRET;
let server;
let baseUrl;
const cookies = {};

async function clearSlots() {
  await pool.query(
    "DELETE FROM reservation WHERE slot_id IN (SELECT id FROM slot WHERE start_at >= $1 AND start_at < $2)",
    [YEAR_START, YEAR_END],
  );
  await pool.query("DELETE FROM slot WHERE start_at >= $1 AND start_at < $2", [YEAR_START, YEAR_END]);
}

//Creates the user in the database, then logs in through the API like the frontend does
async function createAndLogin(role) {
  const email = `copy-week-e2e-${randomUUID()}@example.com`;
  const { hash, salt } = hashPassword(PASSWORD);
  await authRepository.createUser({ email, hash, salt, firstName: "Copy", lastName: "Week", role });
  return loginCookie(baseUrl, email, PASSWORD);
}

async function api(path, { method = "GET", body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}

//Staff create a slot through POST /api/v1/slots (local time, summer time UTC+2)
async function createSlot(day, from, to, tables) {
  const { status, body } = await api("/slots", {
    method: "POST",
    cookie: cookies.staff,
    body: { startAt: `${day}T${from}:00+02:00`, endAt: `${day}T${to}:00+02:00`, tables },
  });
  assert.equal(status, 201);
  return body;
}

const copyWeek = (body, cookie = cookies.staff) => api("/slots/copy-week", { method: "POST", cookie, body });

//Public list of the slots of a day, as visitors and hikers see it
async function slotsOfDay(date) {
  const { status, body } = await api(`/slots?date=${date}`);
  assert.equal(status, 200);
  return body;
}

before(async () => {
  process.env.JWT_SECRET = "copy-week-e2e-test-secret";
  server = app.listen(0, "127.0.0.1");
  baseUrl = await apiBaseUrl(server);
  //Bookings send a confirmation email: no real SMTP server in these tests
  mock.method(emailSender, "send", async () => {});

  await clearSlots();
  await pool.query("DELETE FROM app_user WHERE email LIKE $1", [EMAIL_PATTERN]);
  cookies.staff = await createAndLogin("employee");
  cookies.hiker = await createAndLogin("hiker");
});

beforeEach(async () => {
  await clearSlots();
});

after(async () => {
  mock.restoreAll();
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

void describe("MH-09 copy-week end-to-end", () => {
  void it("repeats a weekly schedule, lets hikers book it and protects booked weeks", async () => {
    //1. Staff set up the source week: lunch on Monday, dinner on Wednesday
    await createSlot(WEEK_0, "12:00", "13:30", [{ tableNumber: 1, seats: 4 }, { tableNumber: 2, seats: 6 }]);
    await createSlot("2087-06-04", "19:00", "21:00", [{ tableNumber: 1, seats: 8 }]);

    //2. They repeat it on the next two weeks
    const copy = await copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 2 });
    assert.equal(copy.status, 201);
    assert.equal(copy.body.createdSlots.length, 4);
    assert.equal(copy.body.replacedSlots, 0);

    //3. Hikers see the copies in the public list, same local times and every seat free
    const copiedLunches = await Promise.all([WEEK_1, WEEK_2].map(slotsOfDay));
    assert.deepEqual(
      copiedLunches.map(([lunch]) => ({ startAt: lunch.startAt, endAt: lunch.endAt, totalSeats: lunch.totalSeats, freeSeats: lunch.freeSeats, bookable: lunch.bookable })),
      [
        { startAt: "2087-06-09T10:00:00.000Z", endAt: "2087-06-09T11:30:00.000Z", totalSeats: 10, freeSeats: 10, bookable: true },
        { startAt: "2087-06-16T10:00:00.000Z", endAt: "2087-06-16T11:30:00.000Z", totalSeats: 10, freeSeats: 10, bookable: true },
      ],
    );
    const [dinner] = await slotsOfDay("2087-06-11");
    assert.equal(dinner.startAt, "2087-06-11T17:00:00.000Z");
    assert.equal(dinner.totalSeats, 8);

    //4. A hiker books the lunch of the first copied week
    const [lunchWeek1] = await slotsOfDay(WEEK_1);
    const booking = await api("/reservations", {
      method: "POST",
      cookie: cookies.hiker,
      body: { slotId: lunchWeek1.id, partySize: 3 },
    });
    assert.equal(booking.status, 201);
    assert.equal((await slotsOfDay(WEEK_1))[0].freeSeats, 7);

    //5. Copying again onto that week is refused, and the booked slot is still there
    const refused = await copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 });
    assert.equal(refused.status, 409);
    assert.equal(refused.body.error, "TARGET_WEEK_HAS_RESERVATIONS");
    assert.equal((await slotsOfDay(WEEK_1))[0].id, lunchWeek1.id);

    //6. It is still refused after the hiker cancels: cancelled bookings are kept as history (MH-08)
    const cancel = await api(`/reservations/${booking.body.id}/cancel`, { method: "POST", cookie: cookies.hiker });
    assert.equal(cancel.status, 200);
    const stillRefused = await copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 });
    assert.equal(stillRefused.status, 409);
    assert.equal(stillRefused.body.error, "TARGET_WEEK_HAS_RESERVATIONS");

    //7. The second copied week has no bookings, so it can be replaced
    const replace = await copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_2 });
    assert.equal(replace.status, 201);
    assert.equal(replace.body.replacedSlots, 2);
    assert.equal(replace.body.createdSlots.length, 2);
  });

  void it("replaces a whole week with the new schedule after staff change the source week", async () => {
    await createSlot(WEEK_0, "12:00", "13:00", [{ tableNumber: 1, seats: 4 }]);
    const first = await copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 });
    assert.equal(first.status, 201);

    //Staff add a dinner on Monday and change nothing else, then copy again
    await createSlot(WEEK_0, "19:00", "20:30", [{ tableNumber: 1, seats: 6 }, { tableNumber: 2, seats: 6 }]);
    const second = await copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 });
    assert.equal(second.status, 201);
    assert.equal(second.body.replacedSlots, 1);

    //The target week shows exactly the new schedule: no slot of the old copy is left
    const monday = await slotsOfDay(WEEK_1);
    assert.deepEqual(
      monday.map(({ startAt, endAt, totalSeats }) => ({ startAt, endAt, totalSeats })),
      [
        { startAt: "2087-06-09T10:00:00.000Z", endAt: "2087-06-09T11:00:00.000Z", totalSeats: 4 },
        { startAt: "2087-06-09T17:00:00.000Z", endAt: "2087-06-09T18:30:00.000Z", totalSeats: 12 },
      ],
    );
    assert.deepEqual(monday.map((slot) => slot.id), second.body.createdSlots.map((slot) => slot.id));
    assert.equal(monday.some((slot) => slot.id === first.body.createdSlots[0].id), false);

    //The copies can be read by staff with their tables, like any other slot
    const detail = await api(`/slots/${monday[1].id}`, { cookie: cookies.staff });
    assert.equal(detail.status, 200);
    assert.deepEqual(detail.body.tables.map((table) => table.seats), [6, 6]);
  });

  void it("changes nothing when a copy would overlap a slot after the target week", async () => {
    //Source week of 9 June: lunch on Monday and a late slot from Sunday 15 June 23:30 to Monday 16 June 01:00
    await createSlot(WEEK_1, "12:00", "13:00", [{ tableNumber: 1, seats: 4 }]);
    const late = await api("/slots", {
      method: "POST",
      cookie: cookies.staff,
      body: { startAt: "2087-06-15T23:30:00+02:00", endAt: `${WEEK_2}T01:00:00+02:00`, tables: [{ tableNumber: 1, seats: 4 }] },
    });
    assert.equal(late.status, 201);
    //Target week of 16 June: a lunch that would be replaced
    await createSlot(WEEK_2, "12:00", "13:00", [{ tableNumber: 1, seats: 8 }]);
    //Outside the target week: a slot on Monday 23 June at 00:30, where the copy of the late slot would end
    await createSlot(WEEK_3, "00:30", "01:30", [{ tableNumber: 1, seats: 4 }]);

    const before = await Promise.all([WEEK_1, "2087-06-15", WEEK_2, WEEK_3].map(slotsOfDay));
    const refused = await copyWeek({ sourceWeekStart: WEEK_1, targetWeekStart: WEEK_2 });

    assert.equal(refused.status, 409);
    assert.equal(refused.body.error, "SLOT_OVERLAP");
    //All or nothing: the lunch of the target week was not replaced, nothing else changed
    const afterCopy = await Promise.all([WEEK_1, "2087-06-15", WEEK_2, WEEK_3].map(slotsOfDay));
    assert.deepEqual(afterCopy, before);
    assert.equal(afterCopy[2][0].totalSeats, 8);
  });

  void it("lets only logged-in staff copy a week", async () => {
    await createSlot(WEEK_0, "12:00", "13:00", [{ tableNumber: 1, seats: 4 }]);

    const anonymous = await copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 }, null);
    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.body.error, "NOT_AUTHENTICATED");

    const hiker = await copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1 }, cookies.hiker);
    assert.equal(hiker.status, 403);
    assert.equal(hiker.body.error, "FORBIDDEN_ROLE");

    assert.deepEqual(await slotsOfDay(WEEK_1), []);
  });
});
