import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import pool from "../../../src/database/connection.js";
import slotRepository from "../../../src/database/slot.repository.js";

afterEach(() => {
  mock.restoreAll();
});

//Fake client for copyWeek: answers each kind of query with the prepared result and records
//every call, so the tests can check the order of the statements and their values
function fakeClient(answers = {}) {
  const calls = [];
  const answer = (name, fallback) => (name in answers ? answers[name] : fallback);
  const client = {
    calls,
    query: mock.fn(async (sql, params) => {
      calls.push({ sql, params });
      if (/^(BEGIN|COMMIT|ROLLBACK)/.test(sql)) return { rows: [] };
      if (sql.includes("pg_advisory_xact_lock")) return { rows: [] };
      if (sql.includes("AS valid")) return { rows: [{ valid: answer("valid", true) }] };
      if (sql.includes("AS is_source")) return { rows: answer("locked", []) };
      if (sql.includes("AS has_reservations")) {
        return { rows: [{ has_reservations: answer("hasReservations", false) }] };
      }
      if (sql.startsWith("DELETE FROM slot")) return { rows: [] };
      if (sql.includes("WITH plan AS MATERIALIZED")) return { rows: answer("newSlots", []) };
      if (sql.includes("INSERT INTO slot_table")) return { rows: answer("tables", []) };
      if (sql.includes("AS overlaps")) return { rows: [{ overlaps: answer("overlaps", false) }] };
      throw new Error(`Unexpected query: ${sql}`);
    }),
    release: mock.fn(),
  };
  mock.method(pool, "connect", async () => client);
  return client;
}

const statements = (client) => client.calls.map(({ sql }) => sql.trim().split(/\s+/)[0]);
const findCall = (client, text) => client.calls.find(({ sql }) => sql.includes(text));
const hasCall = (client, text) => client.calls.some(({ sql }) => sql.includes(text));

const baseInput = {
  sourceWeekStart: "2026-11-02",
  targetWeekStart: "2026-11-09",
  weeks: 2,
  copyMenus: false,
  dayOffset: 7,
  createdBy: 5,
};

//Two source slots (10, 11) and one target slot (3) to replace
const lockedRows = [
  { id: 3, is_source: false },
  { id: 10, is_source: true },
  { id: 11, is_source: true },
];

//Copies of slot 10 (with tables) and slot 11 (without tables) in two weeks
const newSlotRows = [
  { id: 50, source_id: 10, start_at: new Date("2026-11-09T11:00:00.000Z"), end_at: new Date("2026-11-09T12:00:00.000Z") },
  { id: 51, source_id: 11, start_at: new Date("2026-11-09T17:30:00.000Z"), end_at: new Date("2026-11-09T19:00:00.000Z") },
  { id: 52, source_id: 10, start_at: new Date("2026-11-16T11:00:00.000Z"), end_at: new Date("2026-11-16T12:00:00.000Z") },
  { id: 53, source_id: 11, start_at: new Date("2026-11-16T17:30:00.000Z"), end_at: new Date("2026-11-16T19:00:00.000Z") },
];
const tableRows = [
  { slot_id: 50, seats: 4 },
  { slot_id: 50, seats: 6 },
  { slot_id: 52, seats: 4 },
  { slot_id: 52, seats: 6 },
];

void describe("slot repository copyWeek unit (MH-09)", () => {
  void describe("success", () => {
    void it("replaces the target slots, creates the copies and commits", async () => {
      const client = fakeClient({ locked: lockedRows, newSlots: newSlotRows, tables: tableRows });

      const result = await slotRepository.copyWeek(baseInput);

      assert.deepEqual(result, {
        createdSlots: [
          { id: 50, startAt: "2026-11-09T11:00:00.000Z", endAt: "2026-11-09T12:00:00.000Z", totalSeats: 10 },
          { id: 51, startAt: "2026-11-09T17:30:00.000Z", endAt: "2026-11-09T19:00:00.000Z", totalSeats: 0 },
          { id: 52, startAt: "2026-11-16T11:00:00.000Z", endAt: "2026-11-16T12:00:00.000Z", totalSeats: 10 },
          { id: 53, startAt: "2026-11-16T17:30:00.000Z", endAt: "2026-11-16T19:00:00.000Z", totalSeats: 0 },
        ],
        replacedSlots: 1,
      });
      assert.equal(statements(client).at(-1), "COMMIT");
      assert.ok(!statements(client).includes("ROLLBACK"));
      assert.equal(client.release.mock.callCount(), 1);
    });

    void it("takes the advisory lock first, then locks source and target slots in one query in id order", async () => {
      const client = fakeClient({ locked: lockedRows, newSlots: newSlotRows, tables: tableRows });

      await slotRepository.copyWeek(baseInput);

      const advisoryIndex = client.calls.findIndex(({ sql }) => sql.includes("pg_advisory_xact_lock"));
      const lockIndex = client.calls.findIndex(({ sql }) => sql.includes("AS is_source"));
      assert.equal(client.calls[0].sql, "BEGIN");
      assert.equal(advisoryIndex, 1);
      assert.ok(lockIndex > advisoryIndex);
      assert.match(client.calls[advisoryIndex].sql, /hashtext\('slot-time-overlap'\)/);

      const lockCall = client.calls[lockIndex];
      assert.match(lockCall.sql, /ORDER BY id\s+FOR UPDATE/);
      assert.deepEqual(lockCall.params, ["2026-11-02", "2026-11-09", 2]);
      //Only one query locks slot rows, so the lock order is always by id
      assert.equal(client.calls.filter(({ sql }) => /FOR (UPDATE|SHARE)/.test(sql)).length, 1);
    });

    void it("checks reservations and deletes only the target slots", async () => {
      const client = fakeClient({ locked: lockedRows, newSlots: newSlotRows, tables: tableRows });

      await slotRepository.copyWeek(baseInput);

      assert.deepEqual(findCall(client, "AS has_reservations").params, [[3]]);
      const deleteCall = findCall(client, "DELETE FROM slot");
      assert.deepEqual(deleteCall.params, [[3]]);
    });

    void it("copies the source slots with the day offset, weeks, creator and copyMenus flag", async () => {
      const client = fakeClient({ locked: lockedRows, newSlots: newSlotRows, tables: tableRows });

      await slotRepository.copyWeek({ ...baseInput, copyMenus: true });

      const insertCall = findCall(client, "WITH plan AS MATERIALIZED");
      assert.deepEqual(insertCall.params, [[10, 11], 7, 2, 5, true]);
      //Times are shifted in hut local time, so a 12:00 slot stays at 12:00 across DST
      assert.match(insertCall.sql, /AT TIME ZONE 'Europe\/Rome'\) \+ make_interval\(days => \$2::int \+ 7 \* w\.week\)/);
      assert.match(insertCall.sql, /generate_series\(0, \$3::int - 1\)/);
      assert.match(insertCall.sql, /CASE WHEN \$5::boolean THEN menu ELSE NULL END/);
    });

    void it("copies the tables of each source slot into its own copies", async () => {
      const client = fakeClient({ locked: lockedRows, newSlots: newSlotRows, tables: tableRows });

      await slotRepository.copyWeek(baseInput);

      const tableCall = findCall(client, "INSERT INTO slot_table");
      assert.deepEqual(tableCall.params, [
        [50, 51, 52, 53],
        [10, 11, 10, 11],
      ]);
      //Only the layout is copied, never the reservations
      assert.doesNotMatch(tableCall.sql, /reservation/);
    });

    void it("checks the overlap of all the created slots before committing", async () => {
      const client = fakeClient({ locked: lockedRows, newSlots: newSlotRows, tables: tableRows });

      await slotRepository.copyWeek(baseInput);

      const overlapIndex = client.calls.findIndex(({ sql }) => sql.includes("AS overlaps"));
      const commitIndex = client.calls.findIndex(({ sql }) => sql === "COMMIT");
      assert.ok(overlapIndex < commitIndex);
      assert.deepEqual(client.calls[overlapIndex].params, [[50, 51, 52, 53]]);
      //Back-to-back slots must not count as overlapping
      assert.match(client.calls[overlapIndex].sql, /other\.start_at < copied\.end_at\s+AND other\.end_at > copied\.start_at/);
    });

    void it("sums seats given as strings", async () => {
      fakeClient({
        locked: [{ id: 10, is_source: true }],
        newSlots: [newSlotRows[0]],
        tables: [{ slot_id: 50, seats: "4" }, { slot_id: 50, seats: "6" }],
      });

      const result = await slotRepository.copyWeek({ ...baseInput, weeks: 1 });

      assert.equal(result.createdSlots[0].totalSeats, 10);
    });

    void it("skips the reservation check and the delete when the target weeks are empty", async () => {
      const client = fakeClient({
        locked: [{ id: 10, is_source: true }],
        newSlots: [newSlotRows[0]],
        tables: [],
      });

      const result = await slotRepository.copyWeek({ ...baseInput, weeks: 1 });

      assert.equal(result.replacedSlots, 0);
      assert.ok(!hasCall(client, "AS has_reservations"));
      assert.ok(!hasCall(client, "DELETE FROM slot"));
      assert.equal(statements(client).at(-1), "COMMIT");
    });
  });

  void describe("query details", () => {
    void it("locks the source week [start, start + 7 days) and the target weeks [start, start + weeks * 7 days) in hut local time", async () => {
      const client = fakeClient({ locked: lockedRows, newSlots: newSlotRows, tables: tableRows });

      await slotRepository.copyWeek(baseInput);

      const lockSql = findCall(client, "AS is_source").sql;
      //Source week: from Monday 00:00 included to the next Monday 00:00 excluded
      assert.match(lockSql, /start_at >= \(\$1::date::timestamp AT TIME ZONE 'Europe\/Rome'\)/);
      assert.match(lockSql, /start_at < \(\(\$1::date \+ 7\)::timestamp AT TIME ZONE 'Europe\/Rome'\)/);
      //Target weeks: from the first Monday included to the Monday after the last week excluded
      assert.match(lockSql, /start_at >= \(\$2::date::timestamp AT TIME ZONE 'Europe\/Rome'\)/);
      assert.match(lockSql, /start_at < \(\(\$2::date \+ \$3::int \* 7\)::timestamp AT TIME ZONE 'Europe\/Rome'\)/);
      //A slot belongs to the week in which it starts: end_at is never used to choose the weeks
      assert.doesNotMatch(lockSql, /end_at/);
    });

    void it("keeps the original duration when the shifted end is not after the shifted start (DST at night)", async () => {
      const client = fakeClient({ locked: lockedRows, newSlots: newSlotRows, tables: tableRows });

      await slotRepository.copyWeek(baseInput);

      const insertSql = findCall(client, "WITH plan AS MATERIALIZED").sql;
      assert.match(insertSql, /s\.end_at - s\.start_at AS duration/);
      assert.match(insertSql, /CASE WHEN new_end > new_start THEN new_end ELSE new_start \+ duration END/);
    });

    void it("takes the new ids from the slot sequence in a materialized plan, so ids and rows match", async () => {
      const client = fakeClient({ locked: lockedRows, newSlots: newSlotRows, tables: tableRows });

      await slotRepository.copyWeek(baseInput);

      const insertSql = findCall(client, "WITH plan AS MATERIALIZED").sql;
      assert.match(insertSql, /nextval\(pg_get_serial_sequence\('slot', 'id'\)\)::int AS new_id/);
      assert.match(insertSql, /INSERT INTO slot \(id, start_at, end_at, created_by, menu\)/);
      assert.match(insertSql, /JOIN plan ON plan\.new_id = new_slots\.id/);
      assert.match(insertSql, /ORDER BY new_slots\.start_at, new_slots\.id/);
    });

    void it("returns the created slots in the order given by the database", async () => {
      //Rows as the SQL returns them (ordered by start); the repository must not reorder them
      const rows = [newSlotRows[2], newSlotRows[0], newSlotRows[3], newSlotRows[1]];
      fakeClient({ locked: lockedRows, newSlots: rows, tables: tableRows });

      const result = await slotRepository.copyWeek(baseInput);

      assert.deepEqual(result.createdSlots.map((slot) => slot.id), [52, 50, 53, 51]);
    });
  });

  void describe("business rules", () => {
    void it("rolls back when the target week does not start after today", async () => {
      const client = fakeClient({ valid: false });

      const result = await slotRepository.copyWeek(baseInput);

      assert.deepEqual(result, { targetWeekNotValid: true });
      assert.deepEqual(findCall(client, "AS valid").params, ["2026-11-09"]);
      assert.ok(!hasCall(client, "AS is_source"));
      assert.equal(statements(client).at(-1), "ROLLBACK");
      assert.equal(client.release.mock.callCount(), 1);
    });

    void it("rolls back when the source week has no slots, also if the target has some", async () => {
      const client = fakeClient({ locked: [{ id: 3, is_source: false }] });

      const result = await slotRepository.copyWeek(baseInput);

      assert.deepEqual(result, { sourceEmpty: true });
      assert.ok(!hasCall(client, "DELETE FROM slot"));
      assert.ok(!hasCall(client, "INSERT INTO"));
      assert.equal(statements(client).at(-1), "ROLLBACK");
      assert.equal(client.release.mock.callCount(), 1);
    });

    void it("rolls back without deleting when a target slot has reservations", async () => {
      const client = fakeClient({ locked: lockedRows, hasReservations: true });

      const result = await slotRepository.copyWeek(baseInput);

      assert.deepEqual(result, { targetHasReservations: true });
      //Any status blocks the copy, cancelled reservations included
      assert.doesNotMatch(findCall(client, "AS has_reservations").sql, /status/);
      assert.ok(!hasCall(client, "DELETE FROM slot"));
      assert.ok(!hasCall(client, "INSERT INTO"));
      assert.equal(statements(client).at(-1), "ROLLBACK");
      assert.equal(client.release.mock.callCount(), 1);
    });

    void it("rolls back everything when a copy overlaps another slot", async () => {
      const client = fakeClient({ locked: lockedRows, newSlots: newSlotRows, tables: tableRows, overlaps: true });

      const result = await slotRepository.copyWeek(baseInput);

      assert.deepEqual(result, { overlap: true });
      assert.ok(!statements(client).includes("COMMIT"));
      assert.equal(statements(client).at(-1), "ROLLBACK");
      assert.equal(client.release.mock.callCount(), 1);
    });
  });

  void describe("errors", () => {
    void it("propagates a connection error", async () => {
      mock.method(pool, "connect", async () => {
        throw new Error("Connection refused");
      });

      await assert.rejects(() => slotRepository.copyWeek(baseInput), (err) => err.message === "Connection refused");
    });

    void it("rolls back, releases the client and rethrows on a database error", async () => {
      const client = fakeClient({ locked: lockedRows });
      const original = client.query;
      client.query = mock.fn(async (sql, params) => {
        if (sql.includes("WITH plan AS MATERIALIZED")) throw new Error("Database error");
        return original(sql, params);
      });

      await assert.rejects(() => slotRepository.copyWeek(baseInput), (err) => err.message === "Database error");

      assert.equal(statements(client).at(-1), "ROLLBACK");
      assert.ok(!statements(client).includes("COMMIT"));
      assert.equal(client.release.mock.callCount(), 1);
    });
  });
});

void describe("slot repository copySlot unit (MH-09 lock order)", () => {
  void it("takes the advisory lock before locking the source slot", async () => {
    const calls = [];
    const client = {
      query: mock.fn(async (sql) => {
        calls.push(sql);
        if (sql.includes("FOR SHARE")) return { rowCount: 0, rows: [] };
        return { rows: [] };
      }),
      release: mock.fn(),
    };
    mock.method(pool, "connect", async () => client);

    const result = await slotRepository.copySlot({
      startAt: "2026-11-09T11:00:00Z",
      endAt: "2026-11-09T12:00:00Z",
      copyTablesFromSlotId: 10,
      createdBy: 5,
    });

    assert.deepEqual(result, { overlap: false, sourceNotFound: true });
    const advisoryIndex = calls.findIndex((sql) => sql.includes("pg_advisory_xact_lock"));
    const shareIndex = calls.findIndex((sql) => sql.includes("FOR SHARE"));
    assert.ok(advisoryIndex !== -1 && advisoryIndex < shareIndex);
    assert.equal(client.release.mock.callCount(), 1);
  });
});

void describe("slotRepository.findSlotsByDate unit (MH-11)", () => {
  void it("maps s.menu directly for each slot and preserves null when undefined", async (t) => {
    const queryMock = t.mock.method(pool, "query", async () => ({
      rows: [
        {
          id: 10,
          start_at: "2095-06-15T10:00:00.000Z",
          end_at: "2095-06-15T12:00:00.000Z",
          total_seats: 12,
          free_seats: 8,
          bookable: true,
          menu: "* **Lunch**: Canederli in brodo",
        },
        {
          id: 11,
          start_at: "2095-06-15T17:00:00.000Z",
          end_at: "2095-06-15T19:00:00.000Z",
          total_seats: 12,
          free_seats: 12,
          bookable: true,
          menu: null,
        },
      ],
    }));

    const slots = await slotRepository.findSlotsByDate("2095-06-15");

    assert.equal(queryMock.mock.callCount(), 1);
    const [sql, params] = queryMock.mock.calls[0].arguments;
    assert.match(sql, /s\.menu/);
    assert.deepEqual(params, ["2095-06-15"]);

    assert.equal(slots.length, 2);
    assert.equal(slots[0].menu, "* **Lunch**: Canederli in brodo");
    assert.equal(slots[1].menu, null);
  });
});
