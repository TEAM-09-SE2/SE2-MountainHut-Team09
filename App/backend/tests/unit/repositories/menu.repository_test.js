import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import pool from "../../../src/database/connection.js";
import slotRepository from "../../../src/database/slot.repository.js";

function mockClient({ lockedSlot = { id: 7, started: false }, updatedRows = [{ slotId: 7, menu: "Soup" }], failOn } = {}) {
  const client = {
    release: mock.fn(),
    query: mock.fn(async (sql) => {
      if (failOn && failOn.test(sql)) throw new Error(`failed: ${failOn}`);
      if (/FOR UPDATE/.test(sql)) return { rows: lockedSlot ? [lockedSlot] : [] };
      if (/^\s*UPDATE slot/.test(sql)) return { rows: updatedRows };
      return { rows: [] };
    }),
  };
  mock.method(pool, "connect", async () => client);
  return client;
}

const statements = (client) => client.query.mock.calls.map((call) => call.arguments[0].trim().split(/\s+/)[0]);
const updateCall = (client) => client.query.mock.calls.find((call) => /^\s*UPDATE slot/.test(call.arguments[0]));

void describe("updateSlotMenu repository_unit (MH-10)", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  // Verifies the slot row is locked inside a transaction before the menu is written, then committed.
  void it("locks the slot, writes the menu and commits in one transaction", async () => {
    const client = mockClient();

    await slotRepository.updateSlotMenu(7, "Soup");

    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "UPDATE", "COMMIT"]);
    assert.match(client.query.mock.calls[1].arguments[0], /FROM slot[\s\S]*WHERE id = \$1[\s\S]*FOR UPDATE/);
    assert.deepEqual(client.query.mock.calls[1].arguments[1], [7]);
  });

  // Verifies the saved slot id and menu are returned as { slotId, menu }.
  void it("returns the saved slot id and menu", async () => {
    mockClient({ updatedRows: [{ slotId: 7, menu: "Soup" }] });

    assert.deepEqual(await slotRepository.updateSlotMenu(7, "Soup"), { slotId: 7, menu: "Soup" });
  });

  // Verifies the slot id and the menu are sent as query parameters, never inside the SQL text.
  void it("sends the slot id and the menu as parameters", async () => {
    const client = mockClient();
    const menu = "'; DROP TABLE slot; --";

    await slotRepository.updateSlotMenu(7, menu);

    const [sql, params] = updateCall(client).arguments;
    assert.deepEqual(params, [7, menu]);
    assert.ok(!sql.includes(menu));
    assert.match(sql, /SET menu = \$2/);
  });

  // Verifies a null menu is written as NULL, which removes the menu.
  void it("writes null to remove the menu", async () => {
    const client = mockClient({ updatedRows: [{ slotId: 7, menu: null }] });

    assert.deepEqual(await slotRepository.updateSlotMenu(7, null), { slotId: 7, menu: null });
    assert.deepEqual(updateCall(client).arguments[1], [7, null]);
  });

  // Verifies the start of the slot is checked against the database clock at the moment of the update, after the lock.
  void it("only updates a slot that starts after the current database clock", async () => {
    const client = mockClient();

    await slotRepository.updateSlotMenu(7, "Soup");

    assert.match(updateCall(client).arguments[0], /WHERE id = \$1 AND start_at > clock_timestamp\(\)/);
  });

  // Verifies only the menu column is changed and only the row of the given slot.
  void it("changes only the menu of the given slot", async () => {
    const client = mockClient();

    await slotRepository.updateSlotMenu(7, "Soup");

    const sql = updateCall(client).arguments[0];
    assert.match(sql, /UPDATE slot SET menu = \$2\s+WHERE id = \$1/);
    assert.match(sql, /RETURNING id AS "slotId", menu/);
  });

  // Verifies a missing slot rolls back, writes nothing and returns null.
  void it("rolls back and returns null when the slot does not exist", async () => {
    const client = mockClient({ lockedSlot: null });

    assert.equal(await slotRepository.updateSlotMenu(7, "Soup"), null);
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "ROLLBACK"]);
    assert.equal(client.release.mock.callCount(), 1);
  });

  // Verifies a slot that has started is reported as { started: true } and nothing is changed.
  void it("returns { started: true } when the update matches no row", async () => {
    const client = mockClient({ updatedRows: [] });

    assert.deepEqual(await slotRepository.updateSlotMenu(7, "Soup"), { started: true });
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "UPDATE", "COMMIT"]);
  });

  // Verifies the connection goes back to the pool after a successful save.
  void it("releases the connection after saving", async () => {
    const client = mockClient();

    await slotRepository.updateSlotMenu(7, "Soup");

    assert.equal(client.release.mock.callCount(), 1);
  });

  // Verifies a failing lock rolls back, releases the connection and rethrows the error.
  void it("rolls back, releases and rethrows when locking the slot fails", async () => {
    const client = mockClient({ failOn: /FOR UPDATE/ });

    await assert.rejects(slotRepository.updateSlotMenu(7, "Soup"), /failed/);
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "ROLLBACK"]);
    assert.equal(client.release.mock.callCount(), 1);
  });

  // Verifies a failing update rolls back, releases the connection and rethrows the error.
  void it("rolls back, releases and rethrows when the update fails", async () => {
    const client = mockClient({ failOn: /^\s*UPDATE slot/ });

    await assert.rejects(slotRepository.updateSlotMenu(7, "Soup"), /failed/);
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "UPDATE", "ROLLBACK"]);
    assert.equal(client.release.mock.callCount(), 1);
  });

  // Verifies a failing commit rolls back, releases the connection and rethrows the error.
  void it("rolls back, releases and rethrows when the commit fails", async () => {
    const client = mockClient({ failOn: /^COMMIT$/ });

    await assert.rejects(slotRepository.updateSlotMenu(7, "Soup"), /failed/);
    assert.deepEqual(statements(client), ["BEGIN", "SELECT", "UPDATE", "COMMIT", "ROLLBACK"]);
    assert.equal(client.release.mock.callCount(), 1);
  });
});

void describe("listMenus repository_unit (MH-10)", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  // Verifies each row becomes { menu, lastSlot: { id, startAt } } with an ISO UTC start time.
  void it("maps each row to the menu and its last slot", async () => {
    mock.method(pool, "query", async () => ({
      rows: [
        { menu: "**Dinner**\n- Stew", id: 9, start_at: new Date("2085-11-01T17:30:00Z") },
        { menu: "Soup", id: 3, start_at: new Date("2005-01-10T11:00:00Z") },
      ],
    }));

    assert.deepEqual(await slotRepository.listMenus(), [
      { menu: "**Dinner**\n- Stew", lastSlot: { id: 9, startAt: "2085-11-01T17:30:00.000Z" } },
      { menu: "Soup", lastSlot: { id: 3, startAt: "2005-01-10T11:00:00.000Z" } },
    ]);
  });

  // Verifies an empty list is returned when no slot has a menu.
  void it("returns an empty list when there are no rows", async () => {
    mock.method(pool, "query", async () => ({ rows: [] }));

    assert.deepEqual(await slotRepository.listMenus(), []);
  });

  // Verifies slots without a menu are left out and each menu text appears once, compared byte by byte.
  void it("keeps one row per exact menu text and skips slots without a menu", async () => {
    const query = mock.method(pool, "query", async () => ({ rows: [] }));

    await slotRepository.listMenus();

    const sql = query.mock.calls[0].arguments[0];
    assert.match(sql, /WHERE menu IS NOT NULL/);
    assert.match(sql, /DISTINCT ON \(menu COLLATE "C"\)/);
  });

  // Verifies each menu keeps its newest slot and the list is ordered by that slot, newest first.
  void it("picks the newest slot of each menu and orders the list newest first", async () => {
    const query = mock.method(pool, "query", async () => ({ rows: [] }));

    await slotRepository.listMenus();

    const sql = query.mock.calls[0].arguments[0];
    assert.match(sql, /ORDER BY menu COLLATE "C", start_at DESC, id DESC/);
    assert.match(sql, /\)\s+AS latest_slots\s+ORDER BY start_at DESC, id DESC\s*$/);
  });

  // Verifies the query runs on the shared pool without a transaction.
  void it("reads with a single query on the pool", async () => {
    const query = mock.method(pool, "query", async () => ({ rows: [] }));
    const connect = mock.method(pool, "connect");

    await slotRepository.listMenus();

    assert.equal(query.mock.callCount(), 1);
    assert.equal(connect.mock.callCount(), 0);
  });

  // Verifies a database error is passed on.
  void it("rethrows a database error", async () => {
    mock.method(pool, "query", async () => { throw new Error("connection lost"); });

    await assert.rejects(slotRepository.listMenus(), /connection lost/);
  });
});

void describe("getSlotById repository_unit, menu field (MH-10)", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  const row = (menu, table = {}) => ({
    id: 7,
    start_at: new Date("2085-06-01T10:00:00Z"),
    end_at: new Date("2085-06-01T12:00:00Z"),
    menu,
    table_id: 70,
    table_number: 1,
    seats: 4,
    free_seats: "4",
    ...table,
  });

  // Verifies the slot details select the menu of the slot.
  void it("selects the menu column", async () => {
    const query = mock.method(pool, "query", async () => ({ rowCount: 1, rows: [row(null)] }));

    await slotRepository.getSlotById(7);

    assert.match(query.mock.calls[0].arguments[0], /SELECT s\.id, s\.start_at, s\.end_at, s\.menu/);
  });

  // Verifies the slot details include the saved menu text.
  void it("returns the menu with the slot details", async () => {
    mock.method(pool, "query", async () => ({
      rowCount: 2,
      rows: [row("**Soup**"), row("**Soup**", { table_id: 71, table_number: 2, seats: 2, free_seats: "1" })],
    }));

    assert.deepEqual(await slotRepository.getSlotById(7), {
      id: 7,
      startAt: "2085-06-01T10:00:00.000Z",
      endAt: "2085-06-01T12:00:00.000Z",
      totalSeats: 6,
      tables: [
        { id: 70, tableNumber: 1, seats: 4, freeSeats: 4 },
        { id: 71, tableNumber: 2, seats: 2, freeSeats: 1 },
      ],
      menu: "**Soup**",
    });
  });

  // Verifies menu is null, not missing, when the slot has no menu yet.
  void it("returns menu null when the slot has no menu", async () => {
    mock.method(pool, "query", async () => ({ rowCount: 1, rows: [row(null)] }));

    const slot = await slotRepository.getSlotById(7);

    assert.ok(Object.hasOwn(slot, "menu"));
    assert.equal(slot.menu, null);
  });

  // Verifies a slot without tables still returns its menu.
  void it("returns the menu of a slot without tables", async () => {
    mock.method(pool, "query", async () => ({
      rowCount: 1,
      rows: [row("Soup", { table_id: null, table_number: null, seats: null, free_seats: null })],
    }));

    const slot = await slotRepository.getSlotById(7);

    assert.deepEqual(slot.tables, []);
    assert.equal(slot.menu, "Soup");
  });

  // Verifies a missing slot still returns null.
  void it("returns null when the slot does not exist", async () => {
    mock.method(pool, "query", async () => ({ rowCount: 0, rows: [] }));

    assert.equal(await slotRepository.getSlotById(7), null);
  });
});
