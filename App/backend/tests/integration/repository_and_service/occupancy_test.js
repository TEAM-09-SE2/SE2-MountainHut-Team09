import { after, afterEach, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import pool from "../../../src/database/connection.js";
import occupancyService from "../../../src/services/occupancy.service.js";
import { insertSlot, purgeTestUsers } from "../../helpers/testData.js";

// Every row of this file is linked to these users, so the cleanup cannot touch other data.
const TEST_EMAIL_PATTERN = "occupancy-integration-%@example.com";
const TEMPORARY_LAST_NAME = "OccupancyIntegrationTemporary";
let employee;
let hiker;

async function createUser(role) {
  const email = `occupancy-integration-${randomUUID()}@example.com`;
  const { rows: [user] } = await pool.query(
    "INSERT INTO app_user (email, password_hash, salt, first_name, last_name, role) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    [email, "not-a-real-password-hash", "not-a-real-salt", "Occupancy", "Tester", role],
  );
  return user.id;
}

// Deletes the slots of this file and their bookings, keeping the users for the next test.
async function deleteTestSlots() {
  await pool.query(
    "DELETE FROM reservation WHERE slot_id IN (SELECT id FROM slot WHERE created_by = $1) OR hiker_id = $2",
    [employee, hiker],
  );
  await pool.query("DELETE FROM slot WHERE created_by = $1", [employee]);
}

const DEFAULT_TABLES = Object.freeze({ 1: 4 });
const createSlot = (startAt, endAt, seatsByTable = DEFAULT_TABLES) => insertSlot(employee, startAt, endAt, seatsByTable);

// Inserts a booking whose seats are split over the given tables ({ tableNumber: seats }).
async function insertBooking(slotId, seatsByTable, { status = "confirmed", hikerId = hiker, createdBy = null } = {}) {
  const partySize = Object.values(seatsByTable).reduce((sum, seats) => sum + seats, 0);
  const cancelled = status === "cancelled";
  const { rows: [reservation] } = await pool.query(
    `INSERT INTO reservation (hiker_id, slot_id, party_size, status, created_by, cancelled_at, cancelled_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [hikerId, slotId, partySize, status, createdBy, cancelled ? new Date() : null, cancelled ? hikerId : null],
  );
  for (const [tableNumber, seats] of Object.entries(seatsByTable)) {
    await pool.query(
      `INSERT INTO reservation_seat (reservation_id, slot_table_id, slot_id, seats)
       SELECT $1, id, slot_id, $2 FROM slot_table WHERE slot_id = $3 AND table_number = $4`,
      [reservation.id, seats, slotId, tableNumber],
    );
  }
  return reservation.id;
}

const findSlot = (occupancy, slotId) => occupancy.find((slot) => slot.id === slotId);
const slotIds = (occupancy) => occupancy.map((slot) => slot.id);

before(async () => {
  await purgeTestUsers(TEST_EMAIL_PATTERN, TEMPORARY_LAST_NAME);
  employee = await createUser("employee");
  hiker = await createUser("hiker");
});

// Each test starts from no slots and no bookings of this file.
afterEach(deleteTestSlots);

after(async () => {
  try {
    await purgeTestUsers(TEST_EMAIL_PATTERN, TEMPORARY_LAST_NAME);
  } finally {
    await pool.end();
  }
});

void describe("occupancy repository and service integration", () => {
  // Verifies the documented shape: slot totals are the sums of its tables, built from the slot_table_free view.
  void it("returns the booked and free seats of each table and of the whole slot", async () => {
    const slotId = await createSlot("2084-01-10T12:00:00+01:00", "2084-01-10T13:00:00+01:00", { 1: 4, 2: 6, 3: 2 });
    await insertBooking(slotId, { 1: 4 });
    await insertBooking(slotId, { 2: 3 });

    const occupancy = await occupancyService.getOccupancy("2084-01-10", "2084-01-10");

    assert.deepEqual(occupancy, [{
      id: slotId,
      startAt: "2084-01-10T11:00:00.000Z",
      endAt: "2084-01-10T12:00:00.000Z",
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
  });

  // Verifies the CTE counts a party once even when its seats span several tables (one row per table).
  void it("counts a booking spread over several tables as one reservation", async () => {
    const slotId = await createSlot("2084-01-11T12:00:00+01:00", "2084-01-11T13:00:00+01:00", { 1: 4, 2: 4, 3: 4 });
    await insertBooking(slotId, { 1: 4, 2: 4, 3: 2 });

    const slot = findSlot(await occupancyService.getOccupancy("2084-01-11", "2084-01-11"), slotId);

    assert.equal(slot.reservationCount, 1);
    assert.equal(slot.bookedSeats, 10);
  });

  // Verifies a cancelled booking frees its seats and is not counted as a party.
  void it("ignores cancelled bookings in seats and reservation count", async () => {
    const slotId = await createSlot("2084-01-12T12:00:00+01:00", "2084-01-12T13:00:00+01:00", { 1: 6 });
    await insertBooking(slotId, { 1: 2 });
    await insertBooking(slotId, { 1: 3 }, { status: "cancelled" });

    const slot = findSlot(await occupancyService.getOccupancy("2084-01-12", "2084-01-12"), slotId);

    assert.deepEqual(
      { bookedSeats: slot.bookedSeats, freeSeats: slot.freeSeats, reservationCount: slot.reservationCount },
      { bookedSeats: 2, freeSeats: 4, reservationCount: 1 },
    );
  });

  // Verifies a booking entered by staff for a temporary hiker counts like a web booking.
  void it("counts bookings entered by staff for temporary hikers", async () => {
    const slotId = await createSlot("2084-01-13T12:00:00+01:00", "2084-01-13T13:00:00+01:00", { 1: 4 });
    const { rows: [temporary] } = await pool.query(
      "INSERT INTO app_user (first_name, last_name, is_temporary, role) VALUES ('Luca', $1, true, 'hiker') RETURNING id",
      [TEMPORARY_LAST_NAME],
    );
    await insertBooking(slotId, { 1: 3 }, { hikerId: temporary.id, createdBy: employee });

    const slot = findSlot(await occupancyService.getOccupancy("2084-01-13", "2084-01-13"), slotId);

    assert.equal(slot.bookedSeats, 3);
    assert.equal(slot.reservationCount, 1);
  });

  // Verifies the LEFT JOIN keeps a slot with no tables, with zero totals and an empty table list.
  void it("returns a slot without tables with zero seats and no tables", async () => {
    const slotId = await createSlot("2084-01-14T12:00:00+01:00", "2084-01-14T13:00:00+01:00", {});

    const slot = findSlot(await occupancyService.getOccupancy("2084-01-14", "2084-01-14"), slotId);

    assert.deepEqual(
      { totalSeats: slot.totalSeats, bookedSeats: slot.bookedSeats, freeSeats: slot.freeSeats, reservationCount: slot.reservationCount, tables: slot.tables },
      { totalSeats: 0, bookedSeats: 0, freeSeats: 0, reservationCount: 0, tables: [] },
    );
  });

  // Verifies from and to are both included and the days just outside the period are left out.
  void it("includes the slots of the first and last day of the period only", async () => {
    // The slots on 1 and 9 February are just outside the period.
    await createSlot("2084-02-01T12:00:00+01:00", "2084-02-01T13:00:00+01:00");
    const first = await createSlot("2084-02-02T12:00:00+01:00", "2084-02-02T13:00:00+01:00");
    const last = await createSlot("2084-02-08T19:00:00+01:00", "2084-02-08T20:00:00+01:00");
    await createSlot("2084-02-09T12:00:00+01:00", "2084-02-09T13:00:00+01:00");

    const ids = slotIds(await occupancyService.getOccupancy("2084-02-02", "2084-02-08"));

    assert.deepEqual(ids, [first, last]);
  });

  // Verifies the day of a slot is the day it starts in Europe/Rome, in winter (UTC+1) and summer (UTC+2) time.
  void it("assigns a slot near midnight to its start day in hut local time", async () => {
    // 23:30 UTC on 14 Jan is 00:30 on 15 Jan in Rome; 22:30 UTC on 14 Jul is 00:30 on 15 Jul in Rome.
    const winter = await createSlot("2084-01-14T23:30:00Z", "2084-01-15T00:30:00Z");
    const summer = await createSlot("2084-07-14T22:30:00Z", "2084-07-14T23:30:00Z");

    const winterPrevious = slotIds(await occupancyService.getOccupancy("2084-01-14", "2084-01-14"));
    const winterDay = slotIds(await occupancyService.getOccupancy("2084-01-15", "2084-01-15"));
    const summerPrevious = slotIds(await occupancyService.getOccupancy("2084-07-14", "2084-07-14"));
    const summerDay = slotIds(await occupancyService.getOccupancy("2084-07-15", "2084-07-15"));

    assert.deepEqual([winterPrevious.includes(winter), winterDay.includes(winter)], [false, true]);
    assert.deepEqual([summerPrevious.includes(summer), summerDay.includes(summer)], [false, true]);
  });

  // Verifies the order: by start, then by id for slots with the same start, and tables by table number.
  void it("orders slots by start and id, and tables by table number", async () => {
    const late = await createSlot("2084-03-06T19:00:00+01:00", "2084-03-06T20:00:00+01:00");
    const sameStartFirst = await createSlot("2084-03-06T12:00:00+01:00", "2084-03-06T13:00:00+01:00", {});
    // Inserted out of order on purpose: JS objects would iterate integer keys in ascending order.
    for (const [tableNumber, seats] of [[3, 2], [1, 4], [2, 6]]) {
      await pool.query("INSERT INTO slot_table (slot_id, table_number, seats) VALUES ($1, $2, $3)", [sameStartFirst, tableNumber, seats]);
    }
    const sameStartSecond = await createSlot("2084-03-06T12:00:00+01:00", "2084-03-06T14:00:00+01:00");

    const occupancy = await occupancyService.getOccupancy("2084-03-06", "2084-03-06");

    assert.deepEqual(slotIds(occupancy), [sameStartFirst, sameStartSecond, late]);
    assert.deepEqual(occupancy[0].tables.map((table) => table.tableNumber), [1, 2, 3]);
  });

  // Verifies past slots are returned with their current bookings, so staff can compare demand.
  void it("includes past slots with their bookings", async () => {
    const slotId = await createSlot("2016-05-20T12:00:00+02:00", "2016-05-20T13:00:00+02:00", { 1: 4 });
    await insertBooking(slotId, { 1: 4 });

    const slot = findSlot(await occupancyService.getOccupancy("2016-05-20", "2016-05-20"), slotId);

    assert.equal(slot.bookedSeats, 4);
    assert.equal(slot.freeSeats, 0);
  });

  // Verifies a period without slots gives an empty list rather than an error.
  void it("returns an empty list when no slot starts in the period", async () => {
    await createSlot("2084-04-10T12:00:00+02:00", "2084-04-10T13:00:00+02:00");

    const occupancy = await occupancyService.getOccupancy("2084-04-11", "2084-04-20");

    assert.deepEqual(occupancy, []);
  });

  // Verifies reading the occupancy does not change slots, tables or bookings.
  void it("does not modify slots or bookings", async () => {
    const slotId = await createSlot("2084-05-10T12:00:00+02:00", "2084-05-10T13:00:00+02:00", { 1: 4, 2: 4 });
    await insertBooking(slotId, { 1: 2, 2: 1 });
    const snapshot = async () => (await pool.query(
      `SELECT r.id, r.status, r.party_size, rs.slot_table_id, rs.seats, st.seats AS table_seats
       FROM slot_table st
       LEFT JOIN reservation_seat rs ON rs.slot_table_id = st.id
       LEFT JOIN reservation r ON r.id = rs.reservation_id
       WHERE st.slot_id = $1 ORDER BY st.id`,
      [slotId],
    )).rows;
    const beforeRead = await snapshot();

    await occupancyService.getOccupancy("2084-05-10", "2084-05-10");

    assert.deepEqual(await snapshot(), beforeRead);
  });
});
