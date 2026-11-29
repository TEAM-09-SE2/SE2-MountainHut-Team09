import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pool from "../../../src/database/connection.js";
import authRepository from "../../../src/database/auth.repository.js";
import { copyWeek } from "../../../src/services/slot.service.js";
import { hashPassword } from "../../../src/utils/cryptoUtils.js";
import { insertBooking, insertSlot } from "../../helpers/testData.js";

//MH-09 copy-week, service + repository on PostgreSQL.
//All the slots of these tests are in 2089, a year no other test uses: a copy deletes
//every slot that starts in its target weeks, whoever created it.
const YEAR_START = "2089-01-01";
const YEAR_END = "2090-01-01";
const EMAIL_PATTERN = "copy-week-repo-%@example.com";

//Mondays of June 2089 (summer time, UTC+2)
const WEEK_0 = "2089-06-06";
const WEEK_1 = "2089-06-13";
const WEEK_2 = "2089-06-20";
const WEEK_3 = "2089-06-27";

let staffId;
let hikerId;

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
    email: `copy-week-repo-${randomUUID()}@example.com`,
    hash,
    salt,
    firstName: "Copy",
    lastName: "Week",
    role,
  });
  return user.id;
}

//The slots that start in [from, to), with local times in the hut time zone and their tables
async function slotsBetween(from, to) {
  const { rows } = await pool.query(
    `SELECT s.id,
            to_char(s.start_at AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD HH24:MI') AS start_local,
            to_char(s.end_at AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD HH24:MI') AS end_local,
            s.menu, s.created_by,
            COALESCE(json_agg(json_build_object('tableNumber', st.table_number, 'seats', st.seats)
                     ORDER BY st.table_number) FILTER (WHERE st.id IS NOT NULL), '[]') AS tables
     FROM slot s
     LEFT JOIN slot_table st ON st.slot_id = s.id
     WHERE s.start_at >= ($1::date::timestamp AT TIME ZONE 'Europe/Rome')
       AND s.start_at < ($2::date::timestamp AT TIME ZONE 'Europe/Rome')
     GROUP BY s.id
     ORDER BY s.start_at`,
    [from, to],
  );
  return rows;
}

async function countSlots() {
  const { rows } = await pool.query(
    "SELECT count(*)::int AS n FROM slot WHERE start_at >= $1 AND start_at < $2",
    [YEAR_START, YEAR_END],
  );
  return rows[0].n;
}

before(async () => {
  await clearSlots();
  await pool.query("DELETE FROM app_user WHERE email LIKE $1", [EMAIL_PATTERN]);
  staffId = await createUser("employee");
  hikerId = await createUser("hiker");
});

beforeEach(async () => {
  await clearSlots();
});

after(async () => {
  await clearSlots();
  await pool.query("DELETE FROM app_user WHERE email LIKE $1", [EMAIL_PATTERN]);
  await pool.end();
});

void describe("MH-09 copy-week repository and service integration", () => {
  void describe("copy", () => {
    void it("copies every slot of the source week with the same weekday, local times and tables", async () => {
      await insertSlot(staffId, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:30:00+02:00`, { 1: 4, 2: 6 });
      await insertSlot(staffId, "2089-06-08T19:00:00+02:00", "2089-06-08T21:00:00+02:00", { 3: 8 });

      const result = await copyWeek(
        { sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 1, copyMenus: false },
        staffId,
      );

      assert.equal(result.replacedSlots, 0);
      assert.equal(result.createdSlots.length, 2);
      assert.deepEqual(result.createdSlots.map((slot) => slot.totalSeats), [10, 8]);

      const copies = await slotsBetween(WEEK_1, WEEK_2);
      assert.deepEqual(
        copies.map(({ start_local, end_local, tables }) => ({ start_local, end_local, tables })),
        [
          {
            start_local: "2089-06-13 12:00",
            end_local: "2089-06-13 13:30",
            tables: [{ tableNumber: 1, seats: 4 }, { tableNumber: 2, seats: 6 }],
          },
          {
            start_local: "2089-06-15 19:00",
            end_local: "2089-06-15 21:00",
            tables: [{ tableNumber: 3, seats: 8 }],
          },
        ],
      );
      assert.deepEqual(copies.map((slot) => slot.id), result.createdSlots.map((slot) => slot.id));
      //The source week is not changed
      assert.equal((await slotsBetween(WEEK_0, WEEK_1)).length, 2);
    });

    void it("fills several consecutive weeks and returns the slots ordered by start", async () => {
      await insertSlot(staffId, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });

      const result = await copyWeek(
        { sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 3, copyMenus: false },
        staffId,
      );

      assert.deepEqual(
        result.createdSlots.map((slot) => slot.startAt),
        ["2089-06-13T10:00:00.000Z", "2089-06-20T10:00:00.000Z", "2089-06-27T10:00:00.000Z"],
      );
      assert.equal((await slotsBetween(WEEK_1, "2089-07-04")).length, 3);
    });

    void it("sets the logged-in staff member as creator of the copies", async () => {
      const otherStaffId = await createUser("warden");
      await insertSlot(otherStaffId, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });

      await copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 1, copyMenus: false }, staffId);

      const [copy] = await slotsBetween(WEEK_1, WEEK_2);
      assert.equal(copy.created_by, staffId);
    });

    void it("can copy a week into earlier weeks", async () => {
      await insertSlot(staffId, `${WEEK_3}T12:00:00+02:00`, `${WEEK_3}T13:00:00+02:00`, { 1: 4 });

      await copyWeek({ sourceWeekStart: WEEK_3, targetWeekStart: WEEK_1, weeks: 2, copyMenus: false }, staffId);

      const copies = await slotsBetween(WEEK_1, WEEK_3);
      assert.deepEqual(copies.map((slot) => slot.start_local), ["2089-06-13 12:00", "2089-06-20 12:00"]);
    });
  });

  void describe("menus", () => {
    void it("does not copy the menus by default", async () => {
      const sourceId = await insertSlot(staffId, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });
      await pool.query("UPDATE slot SET menu = $1 WHERE id = $2", ["**Lunch**\n- Polenta", sourceId]);

      await copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 1, copyMenus: false }, staffId);

      const [copy] = await slotsBetween(WEEK_1, WEEK_2);
      assert.equal(copy.menu, null);
    });

    void it("copies each menu with copyMenus = true, as an independent copy", async () => {
      const sourceId = await insertSlot(staffId, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });
      await insertSlot(staffId, `${WEEK_0}T19:00:00+02:00`, `${WEEK_0}T20:00:00+02:00`, { 1: 4 });
      await pool.query("UPDATE slot SET menu = $1 WHERE id = $2", ["**Lunch**\n- Polenta", sourceId]);

      await copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 1, copyMenus: true }, staffId);

      const copies = await slotsBetween(WEEK_1, WEEK_2);
      //A source slot without a menu gives a copy without a menu
      assert.deepEqual(copies.map((slot) => slot.menu), ["**Lunch**\n- Polenta", null]);

      //Changing the copy does not change the source slot
      await pool.query("UPDATE slot SET menu = 'Changed' WHERE id = $1", [copies[0].id]);
      const { rows } = await pool.query("SELECT menu FROM slot WHERE id = $1", [sourceId]);
      assert.equal(rows[0].menu, "**Lunch**\n- Polenta");
    });
  });

  void describe("time zone and week bounds", () => {
    void it("keeps the local time across the end of summer time", async () => {
      //Summer time ends on Sunday 30 October 2089: 12:00 is 10:00 UTC before and 11:00 UTC after
      await insertSlot(staffId, "2089-10-24T12:00:00+02:00", "2089-10-24T13:00:00+02:00", { 1: 4 });

      const result = await copyWeek(
        { sourceWeekStart: "2089-10-24", targetWeekStart: "2089-10-31", weeks: 1, copyMenus: false },
        staffId,
      );

      assert.equal(result.createdSlots[0].startAt, "2089-10-31T11:00:00.000Z");
      assert.equal(result.createdSlots[0].endAt, "2089-10-31T12:00:00.000Z");
      const [copy] = await slotsBetween("2089-10-31", "2089-11-07");
      assert.equal(copy.start_local, "2089-10-31 12:00");
    });

    void it("copies a slot that starts on Sunday and ends on Monday with the week in which it starts", async () => {
      await insertSlot(staffId, "2089-06-12T23:00:00+02:00", "2089-06-13T01:00:00+02:00", { 1: 4 });

      const result = await copyWeek(
        { sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 1, copyMenus: false },
        staffId,
      );

      assert.equal(result.createdSlots.length, 1);
      const [copy] = await slotsBetween(WEEK_1, WEEK_2);
      assert.equal(copy.start_local, "2089-06-19 23:00");
      assert.equal(copy.end_local, "2089-06-20 01:00");
    });

    void it("does not take as source a slot that starts the Sunday before and ends in the source week", async () => {
      await insertSlot(staffId, "2089-06-05T23:00:00+02:00", "2089-06-06T01:00:00+02:00", { 1: 4 });

      await assert.rejects(
        () => copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 1, copyMenus: false }, staffId),
        (err) => err.code === "NO_SLOTS_IN_SOURCE_WEEK" && err.statusCode === 404,
      );
    });

    void it("allows a copy that ends exactly when the next slot starts", async () => {
      //Copy: Sunday 22:00-Monday 00:00; existing slot from that Monday 00:00, outside the target week
      await insertSlot(staffId, "2089-06-12T22:00:00+02:00", "2089-06-13T00:00:00+02:00", { 1: 4 });
      await insertSlot(staffId, `${WEEK_2}T00:00:00+02:00`, `${WEEK_2}T01:00:00+02:00`, { 1: 4 });

      const result = await copyWeek(
        { sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 1, copyMenus: false },
        staffId,
      );

      assert.equal(result.createdSlots.length, 1);
      assert.equal((await slotsBetween(WEEK_2, WEEK_3)).length, 1);
    });
  });

  void describe("existing schedule", () => {
    void it("replaces the target week completely when it has no reservations", async () => {
      await insertSlot(staffId, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });
      const oldA = await insertSlot(staffId, `${WEEK_1}T08:00:00+02:00`, `${WEEK_1}T09:00:00+02:00`, { 1: 2 });
      const oldB = await insertSlot(staffId, "2089-06-16T19:00:00+02:00", "2089-06-16T20:00:00+02:00", { 1: 2, 2: 2 });

      const result = await copyWeek(
        { sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 1, copyMenus: false },
        staffId,
      );

      assert.equal(result.replacedSlots, 2);
      const target = await slotsBetween(WEEK_1, WEEK_2);
      assert.deepEqual(target.map((slot) => slot.start_local), ["2089-06-13 12:00"]);
      //The old slots and their tables are gone (ON DELETE CASCADE)
      const { rows } = await pool.query(
        "SELECT (SELECT count(*) FROM slot WHERE id = ANY($1::int[]))::int AS slots, (SELECT count(*) FROM slot_table WHERE slot_id = ANY($1::int[]))::int AS tables",
        [[oldA, oldB]],
      );
      assert.deepEqual(rows[0], { slots: 0, tables: 0 });
    });

    void it("does not replace a slot that starts the Sunday before the target week", async () => {
      await insertSlot(staffId, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });
      //Sunday 19 June 23:00 - Monday 20 June 01:00: it belongs to WEEK_1, although it ends in WEEK_2
      const previousWeekSlot = await insertSlot(staffId, "2089-06-19T23:00:00+02:00", `${WEEK_2}T01:00:00+02:00`, { 1: 4 });

      const result = await copyWeek(
        { sourceWeekStart: WEEK_0, targetWeekStart: WEEK_2, weeks: 1, copyMenus: false },
        staffId,
      );

      assert.equal(result.replacedSlots, 0);
      const { rowCount } = await pool.query("SELECT 1 FROM slot WHERE id = $1", [previousWeekSlot]);
      assert.equal(rowCount, 1);
    });

    void it("refuses with 409 when a target slot has a confirmed reservation, and changes nothing", async () => {
      await insertSlot(staffId, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });
      const bookedId = await insertSlot(staffId, `${WEEK_2}T12:00:00+02:00`, `${WEEK_2}T13:00:00+02:00`, { 1: 4 });
      await insertSlot(staffId, `${WEEK_1}T19:00:00+02:00`, `${WEEK_1}T20:00:00+02:00`, { 1: 4 });
      await insertBooking(hikerId, bookedId, 2);
      const before = await countSlots();

      await assert.rejects(
        () => copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 2, copyMenus: false }, staffId),
        (err) => err.code === "TARGET_WEEK_HAS_RESERVATIONS" && err.statusCode === 409,
      );

      //All or nothing: the free target week is not replaced either
      assert.equal(await countSlots(), before);
      assert.deepEqual((await slotsBetween(WEEK_1, WEEK_2)).map((slot) => slot.start_local), ["2089-06-13 19:00"]);
    });

    void it("refuses with 409 also when the reservation is cancelled", async () => {
      await insertSlot(staffId, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4 });
      const bookedId = await insertSlot(staffId, `${WEEK_1}T12:00:00+02:00`, `${WEEK_1}T13:00:00+02:00`, { 1: 4 });
      const reservationId = await insertBooking(hikerId, bookedId, 2);
      await pool.query(
        "UPDATE reservation SET status = 'cancelled', cancelled_at = now(), cancelled_by = $1 WHERE id = $2",
        [hikerId, reservationId],
      );

      await assert.rejects(
        () => copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 1, copyMenus: false }, staffId),
        (err) => err.code === "TARGET_WEEK_HAS_RESERVATIONS",
      );
      const { rowCount } = await pool.query("SELECT 1 FROM slot WHERE id = $1", [bookedId]);
      assert.equal(rowCount, 1);
    });

    void it("copies a booked source slot without its reservations", async () => {
      const sourceId = await insertSlot(staffId, `${WEEK_0}T12:00:00+02:00`, `${WEEK_0}T13:00:00+02:00`, { 1: 4, 2: 4 });
      await insertBooking(hikerId, sourceId, 3);

      const result = await copyWeek(
        { sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 1, copyMenus: false },
        staffId,
      );

      const copyId = result.createdSlots[0].id;
      const { rows } = await pool.query(
        `SELECT (SELECT count(*) FROM reservation WHERE slot_id = $1)::int AS reservations,
                (SELECT COALESCE(sum(free_seats), 0) FROM slot_table_free WHERE slot_id = $1)::int AS free_seats`,
        [copyId],
      );
      assert.deepEqual(rows[0], { reservations: 0, free_seats: 8 });
    });
  });

  void describe("errors", () => {
    void it("refuses with 409 SLOT_OVERLAP when a copy overlaps a slot after the last target week, and changes nothing", async () => {
      //Copy: Sunday 23:00-Monday 01:00; existing slot on the Monday after the target week at 00:30
      await insertSlot(staffId, "2089-06-12T23:00:00+02:00", "2089-06-13T01:00:00+02:00", { 1: 4 });
      const replaceable = await insertSlot(staffId, `${WEEK_1}T12:00:00+02:00`, `${WEEK_1}T13:00:00+02:00`, { 1: 4 });
      await insertSlot(staffId, `${WEEK_2}T00:30:00+02:00`, `${WEEK_2}T01:30:00+02:00`, { 1: 4 });
      const before = await countSlots();

      await assert.rejects(
        () => copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 1, copyMenus: false }, staffId),
        (err) => err.code === "SLOT_OVERLAP" && err.statusCode === 409,
      );

      //The rollback also restores the target slot that had been deleted
      assert.equal(await countSlots(), before);
      const { rowCount } = await pool.query("SELECT 1 FROM slot WHERE id = $1", [replaceable]);
      assert.equal(rowCount, 1);
    });

    void it("refuses with 404 when the source week has no slots", async () => {
      await insertSlot(staffId, `${WEEK_1}T12:00:00+02:00`, `${WEEK_1}T13:00:00+02:00`, { 1: 4 });

      await assert.rejects(
        () => copyWeek({ sourceWeekStart: WEEK_0, targetWeekStart: WEEK_1, weeks: 1, copyMenus: false }, staffId),
        (err) => err.code === "NO_SLOTS_IN_SOURCE_WEEK" && err.statusCode === 404,
      );
      //The target week is not replaced
      assert.equal((await slotsBetween(WEEK_1, WEEK_2)).length, 1);
    });

    void it("refuses with 422 when the target week does not start after today", async () => {
      await assert.rejects(
        () => copyWeek({ sourceWeekStart: "2020-01-13", targetWeekStart: "2020-01-06", weeks: 1, copyMenus: false }, staffId),
        (err) => err.code === "TARGET_WEEK_NOT_VALID" && err.statusCode === 422,
      );
    });

    void it("refuses with 422 when the target weeks include the source week", async () => {
      await insertSlot(staffId, `${WEEK_1}T12:00:00+02:00`, `${WEEK_1}T13:00:00+02:00`, { 1: 4 });

      await assert.rejects(
        () => copyWeek({ sourceWeekStart: WEEK_1, targetWeekStart: WEEK_0, weeks: 2, copyMenus: false }, staffId),
        (err) => err.code === "TARGET_WEEK_NOT_VALID" && err.statusCode === 422,
      );
      assert.equal(await countSlots(), 1);
    });
  });
});
