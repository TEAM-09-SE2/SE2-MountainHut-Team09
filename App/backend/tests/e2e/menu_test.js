import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import app from "../../src/app.js";
import pool from "../../src/database/connection.js";
import { hashPassword } from "../../src/utils/cryptoUtils.js";

const TEST_EMAIL_PATTERN = "menu-e2e-%";
const PASSWORD = "password123";
const MENU = "**Dinner**\n- Barley soup\n- Venison stew\n  - *with polenta*\n- Blueberry tart";
const originalJwtSecret = process.env.JWT_SECRET;
const server = app.listen(0, "127.0.0.1");
let baseUrl;
let giulia;
let marco;
let ada;

async function purgeTestData() {
  const testUsers = "SELECT id FROM app_user WHERE email LIKE $1";
  await pool.query(`DELETE FROM slot WHERE created_by IN (${testUsers})`, [TEST_EMAIL_PATTERN]);
  await pool.query("DELETE FROM app_user WHERE email LIKE $1", [TEST_EMAIL_PATTERN]);
}

async function login(email, password = PASSWORD) {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(response.status, 200);
  const token = response.headers.get("set-cookie").match(/(?:^|,\s*)token=([^;]+)/)[1];
  return { ...(await response.json()), cookie: `token=${token}` };
}

async function createUser(role, firstName, lastName, mustChangePassword = false) {
  const email = `menu-e2e-${randomUUID()}@example.com`;
  const { salt, hash } = hashPassword(PASSWORD);
  await pool.query(
    `INSERT INTO app_user (email, password_hash, salt, first_name, last_name, role, must_change_password)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [email, hash, salt, firstName, lastName, role, mustChangePassword],
  );
  return login(email);
}

async function createSlot(startAt, menu = null) {
  const { rows: [slot] } = await pool.query(
    `INSERT INTO slot (start_at, end_at, created_by, menu)
     VALUES ($1::timestamptz, $1::timestamptz + interval '2 hours', $2, $3)
     RETURNING id, start_at`,
    [startAt, giulia.id, menu],
  );
  await pool.query("INSERT INTO slot_table (slot_id, table_number, seats) VALUES ($1, 1, 4), ($1, 2, 2)", [slot.id]);
  return { id: slot.id, startAt: slot.start_at.toISOString() };
}

async function createSlotFromNow(startOffset, endOffset, menu) {
  const { rows: [slot] } = await pool.query(
    `INSERT INTO slot (start_at, end_at, created_by, menu)
     VALUES (now() + $1::interval, now() + $2::interval, $3, $4)
     RETURNING id, start_at`,
    [startOffset, endOffset, giulia.id, menu],
  );
  return { id: slot.id, startAt: slot.start_at.toISOString() };
}

async function request(method, path, user, body) {
  const headers = {};
  if (user) headers.cookie = user.cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 204) return { status: 204 };
  assert.match(response.headers.get("content-type"), /^application\/json/);
  return { status: response.status, body: await response.json() };
}

const saveMenu = (user, slotId, menu) => request("PUT", `/slots/${slotId}/menu`, user, { menu });
const slotMenu = async (slotId) => (await request("GET", `/slots/${slotId}`, giulia)).body.menu;

async function reusableMenus(user, slots) {
  const ids = new Set(slots.map(({ id }) => id));
  const response = await request("GET", "/staff/menus", user);
  assert.equal(response.status, 200);
  return response.body.filter(({ lastSlot }) => ids.has(lastSlot.id));
}

before(async () => {
  process.env.JWT_SECRET = "menu-e2e-test-secret";
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.once("listening", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
  await purgeTestData();
  giulia = await createUser("employee", "Giulia", "Bianchi");
  marco = await createUser("warden", "Marco", "Rossi");
  ada = await createUser("hiker", "Ada", "Lovelace");
});

after(async () => {
  await purgeTestData();
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });
  await pool.end();
  if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalJwtSecret;
});

void describe("Define menus end to end (MH-10)", () => {
  // Verifies an employee writes a Markdown menu, reads it in the slot details and finds it among the reusable menus.
  void it("lets an employee write a menu, read it back and find it for reuse", async () => {
    const slot = await createSlot("2086-03-02T10:00:00Z");
    const menu = `${MENU}\n${randomUUID()}`;

    const saved = await saveMenu(giulia, slot.id, `\n${menu}\n\n`);
    const details = await request("GET", `/slots/${slot.id}`, giulia);

    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body, { slotId: slot.id, menu });
    assert.equal(details.status, 200);
    assert.equal(details.body.menu, menu);
    assert.equal(details.body.totalSeats, 6);
    assert.deepEqual(await reusableMenus(giulia, [slot]), [{ menu, lastSlot: slot }]);
  });

  // Verifies a warden changes a menu and then removes it, and the removed menu is no longer offered for reuse.
  void it("lets a warden change and then remove a menu", async () => {
    const slot = await createSlot("2086-03-03T10:00:00Z", `Soup ${randomUUID()}`);

    const changed = await saveMenu(marco, slot.id, "**Pasta** al ragù");
    assert.equal(changed.status, 200);
    assert.equal(await slotMenu(slot.id), "**Pasta** al ragù");

    const removed = await saveMenu(marco, slot.id, null);
    assert.equal(removed.status, 200);
    assert.deepEqual(removed.body, { slotId: slot.id, menu: null });
    assert.equal(await slotMenu(slot.id), null);
    assert.deepEqual(await reusableMenus(marco, [slot]), []);
  });

  // Verifies staff reuse the menu of a past slot for a new slot and change it there only (issues #39 and #59).
  void it("reuses a past menu for a new slot and changes only the new slot", async () => {
    const pastMenu = `**Alpine menu** ${randomUUID()}\n- Barley soup\n- Apple strudel`;
    const pastSlot = await createSlot("2006-03-04T10:00:00Z", pastMenu);
    const newSlot = await createSlot("2086-03-04T10:00:00Z");

    const [offered] = await reusableMenus(giulia, [pastSlot, newSlot]);
    assert.deepEqual(offered, { menu: pastMenu, lastSlot: pastSlot });

    const reused = `${offered.menu}\n  - *with cream*`;
    assert.equal((await saveMenu(giulia, newSlot.id, reused)).status, 200);

    assert.equal(await slotMenu(newSlot.id), reused);
    assert.equal(await slotMenu(pastSlot.id), pastMenu);
    assert.deepEqual(await reusableMenus(giulia, [pastSlot, newSlot]), [
      { menu: reused, lastSlot: newSlot },
      { menu: pastMenu, lastSlot: pastSlot },
    ]);
  });

  // Verifies the same menu saved on two slots is listed once, and editing or removing it on one slot leaves the other (issue #59).
  void it("keeps each slot's copy of a shared menu separate", async () => {
    const menu = `Polenta ${randomUUID()}`;
    const monday = await createSlot("2086-03-09T10:00:00Z");
    const tuesday = await createSlot("2086-03-10T10:00:00Z");
    await saveMenu(giulia, monday.id, menu);
    await saveMenu(giulia, tuesday.id, menu);

    assert.deepEqual(await reusableMenus(giulia, [monday, tuesday]), [{ menu, lastSlot: tuesday }]);

    await saveMenu(marco, tuesday.id, `${menu} and cheese`);
    assert.equal(await slotMenu(monday.id), menu);
    assert.deepEqual(await reusableMenus(giulia, [monday, tuesday]), [
      { menu: `${menu} and cheese`, lastSlot: tuesday },
      { menu, lastSlot: monday },
    ]);

    await saveMenu(giulia, monday.id, null);
    assert.equal(await slotMenu(monday.id), null);
    assert.equal(await slotMenu(tuesday.id), `${menu} and cheese`);
  });

  // Verifies the menu of a running slot and of a past slot stays as it was (issue #59).
  void it("keeps the menu of a started or past slot unchanged", async () => {
    const running = await createSlotFromNow("-30 minutes", "90 minutes", "Soup of the day");
    const past = await createSlot("2006-03-11T10:00:00Z", "Barley soup");

    const results = await Promise.all([running, past].map(async (slot) => {
      const change = await saveMenu(giulia, slot.id, "Changed");
      const remove = await saveMenu(giulia, slot.id, null);
      return [change, remove];
    }));
    for (const responses of results) {
      for (const response of responses) {
        assert.equal(response.status, 422);
        assert.deepEqual(response.body, { error: "SLOT_STARTED", message: "The slot has already started." });
      }
    }
    assert.equal(await slotMenu(running.id), "Soup of the day");
    assert.equal(await slotMenu(past.id), "Barley soup");
  });

  // Verifies a slot starting soon can still get its menu, since the rule is the start of the slot.
  void it("lets staff change the menu of a slot that starts in a few minutes", async () => {
    const soon = await createSlotFromNow("10 minutes", "2 hours", "Soup");

    const response = await saveMenu(marco, soon.id, "Stew");

    assert.equal(response.status, 200);
    assert.equal(await slotMenu(soon.id), "Stew");
  });

  // Verifies invalid requests are rejected and leave the saved menu untouched.
  void it("rejects invalid menus and ids without changing the saved menu", async () => {
    const slot = await createSlot("2086-03-12T10:00:00Z", "Soup");

    const invalidMenus = ["a".repeat(5001), 42, ["Soup"], "Soup\u0000"];
    const responses = await Promise.all(invalidMenus.map((menu) => saveMenu(giulia, slot.id, menu)));
    for (const response of responses) {
      assert.equal(response.status, 400);
      assert.equal(response.body.error, "INVALID_INPUT");
    }
    const missingField = await request("PUT", `/slots/${slot.id}/menu`, giulia, {});
    const badId = await saveMenu(giulia, "abc", "Pasta");
    const missingSlot = await saveMenu(giulia, 2147483647, "Pasta");

    assert.equal(missingField.status, 400);
    assert.equal(badId.status, 400);
    assert.deepEqual(missingSlot.body, { error: "SLOT_NOT_FOUND", message: "The slot does not exist." });
    assert.equal(missingSlot.status, 404);
    assert.equal(await slotMenu(slot.id), "Soup");
  });

  // Verifies a menu of exactly 5,000 code points makes the full trip through the database.
  void it("saves and returns a menu of exactly 5,000 code points", async () => {
    const slot = await createSlot("2086-03-13T10:00:00Z");
    const menu = `${"🥾".repeat(4000)}${"é".repeat(500)}`;

    const response = await saveMenu(giulia, slot.id, menu);

    assert.equal(response.status, 200);
    assert.equal(await slotMenu(slot.id), menu);
  });

  // Verifies hikers and visitors cannot write menus or read the staff menu list, and the menu stays as it was.
  void it("keeps hikers and visitors away from the staff menu endpoints", async () => {
    const slot = await createSlot("2086-03-14T10:00:00Z", "Soup");

    const hikerWrite = await saveMenu(ada, slot.id, "Hacked");
    const hikerRead = await request("GET", "/staff/menus", ada);
    const visitorWrite = await saveMenu(null, slot.id, null);
    const visitorRead = await request("GET", "/staff/menus", null);

    assert.deepEqual([hikerWrite.status, hikerWrite.body.error], [403, "FORBIDDEN_ROLE"]);
    assert.deepEqual([hikerRead.status, hikerRead.body.error], [403, "FORBIDDEN_ROLE"]);
    assert.deepEqual([visitorWrite.status, visitorWrite.body.error], [401, "NOT_AUTHENTICATED"]);
    assert.deepEqual([visitorRead.status, visitorRead.body.error], [401, "NOT_AUTHENTICATED"]);
    assert.equal(await slotMenu(slot.id), "Soup");
  });

  // Verifies a new employee must change the temporary password before managing menus.
  void it("asks a new employee to change the temporary password before managing menus", async () => {
    const slot = await createSlot("2086-03-15T10:00:00Z");
    const newcomer = await createUser("employee", "Luca", "Verdi", true);
    assert.equal(newcomer.mustChangePassword, true);

    const blockedWrite = await saveMenu(newcomer, slot.id, "Soup");
    const blockedRead = await request("GET", "/staff/menus", newcomer);
    assert.deepEqual([blockedWrite.status, blockedWrite.body.error], [403, "PASSWORD_CHANGE_REQUIRED"]);
    assert.deepEqual([blockedRead.status, blockedRead.body.error], [403, "PASSWORD_CHANGE_REQUIRED"]);
    assert.equal(await slotMenu(slot.id), null);

    const changed = await request("PUT", "/auth/password", newcomer, { currentPassword: PASSWORD, newPassword: "NewMenuPass123!" });
    assert.equal(changed.status, 204);

    const saved = await saveMenu(newcomer, slot.id, "Soup");
    assert.equal(saved.status, 200);
    assert.equal(await slotMenu(slot.id), "Soup");
  });
});
