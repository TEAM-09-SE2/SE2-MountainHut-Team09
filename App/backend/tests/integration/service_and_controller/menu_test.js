import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import app from "../../../src/app.js";
import pool from "../../../src/database/connection.js";
import authRepository from "../../../src/database/auth.repository.js";
import slotRepository from "../../../src/database/slot.repository.js";

const originalJwtSecret = process.env.JWT_SECRET;
const testJwtSecret = "menu-integration-test-secret";
const defaultTokenOptions = { expiresIn: "1d" };
const server = app.listen(0, "127.0.0.1");
let baseUrl;

const MENU = "**Dinner**\n- Barley soup\n- Venison stew\n  - *with polenta*\n- Blueberry tart";
const USERS = [
  { id: 21, role: "employee", mustChangePassword: false },
  { id: 22, role: "warden", mustChangePassword: false },
  { id: 23, role: "hiker", mustChangePassword: false },
  { id: 24, role: "employee", mustChangePassword: true },
];

function loginCookie(id, secret = testJwtSecret, options = defaultTokenOptions) {
  return `token=${jwt.sign({ id }, secret, options)}`;
}

const employee = loginCookie(21);
const warden = loginCookie(22);
const hiker = loginCookie(23);
const temporaryPasswordEmployee = loginCookie(24);
const deletedUser = loginCookie(25);

async function send(method, path, { cookie, body, contentType = "application/json" } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body !== undefined && contentType) headers["content-type"] = contentType;
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body });
  assert.match(response.headers.get("content-type"), /^application\/json/);
  return { status: response.status, body: await response.json() };
}

const saveMenu = (id, menu, cookie = employee) => send("PUT", `/slots/${id}/menu`, { cookie, body: JSON.stringify({ menu }) });
const saveRaw = (id, body, options = {}) => send("PUT", `/slots/${id}/menu`, { cookie: employee, body, ...options });
const reusableMenus = (cookie) => send("GET", "/staff/menus", { cookie });

function mockSave(result = (slotId, menu) => ({ slotId, menu })) {
  return mock.method(slotRepository, "updateSlotMenu", async (...args) => result(...args));
}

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
  mock.method(pool, "query", async () => { throw new Error("The database must not be used."); });
  mock.method(pool, "connect", async () => { throw new Error("The database must not be used."); });
  mock.method(authRepository, "findUserById", async (id) => USERS.find((user) => user.id === id) ?? null);
});

afterEach(() => {
  mock.restoreAll();
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });
  if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalJwtSecret;
});

void describe("PUT /api/v1/slots/:id/menu service and controller integration (MH-10)", () => {
  // Verifies an employee saves a Markdown menu: the service trims it and the response is { slotId, menu }.
  void it("saves a trimmed Markdown menu for an employee", async () => {
    const save = mockSave();

    const response = await saveMenu(7, `\n  ${MENU}  \n`);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { slotId: 7, menu: MENU });
    assert.deepEqual(save.mock.calls[0].arguments, [7, MENU]);
  });

  // Verifies a warden can save a menu too.
  void it("saves a menu for a warden", async () => {
    const save = mockSave();

    const response = await saveMenu(8, "Soup", warden);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { slotId: 8, menu: "Soup" });
    assert.equal(save.mock.callCount(), 1);
  });

  // Verifies null and a whitespace-only text both reach the database as null, which removes the menu.
  void it("removes the menu for null and for a whitespace-only text", async () => {
    const save = mockSave();

    const responses = await Promise.all([null, "", "  \n\t "].map((menu) => saveMenu(7, menu)));
    for (const response of responses) {
      assert.equal(response.status, 200);
      assert.deepEqual(response.body, { slotId: 7, menu: null });
    }
    assert.deepEqual(save.mock.calls.map((call) => call.arguments), [[7, null], [7, null], [7, null]]);
  });

  // Verifies the 5,000 code point limit over HTTP, where an emoji is sent as two UTF-16 units.
  void it("accepts 5,000 emoji and rejects 5,001 with 400 INVALID_INPUT", async () => {
    const save = mockSave();

    const accepted = await saveMenu(7, "🍲".repeat(5000));
    const rejected = await saveMenu(7, "🍲".repeat(5001));

    assert.equal(accepted.status, 200);
    assert.equal(accepted.body.menu, "🍲".repeat(5000));
    assert.equal(rejected.status, 400);
    assert.deepEqual(rejected.body, { error: "INVALID_INPUT", message: "menu must contain at most 5000 characters after trimming." });
    assert.equal(save.mock.callCount(), 1);
  });

  for (const menu of [42, true, ["Soup"], { text: "Soup" }]) {
    // Verifies a menu that is not a string or null is rejected with 400 and nothing is saved.
    void it(`rejects the menu ${JSON.stringify(menu)} with 400 INVALID_INPUT`, async () => {
      const save = mockSave();

      const response = await saveMenu(7, menu);

      assert.equal(response.status, 400);
      assert.deepEqual(response.body, { error: "INVALID_INPUT", message: "menu must be a string or null." });
      assert.equal(save.mock.callCount(), 0);
    });
  }

  for (const { name, body, options } of [
    { name: "a body without the menu field", body: "{}" },
    { name: "a JSON array body", body: '["Soup"]' },
    { name: "a request without a body" },
    { name: "a JSON body sent as text/plain", body: '{"menu":"Soup"}', options: { contentType: "text/plain" } },
  ]) {
    // Verifies a request that does not carry a menu field is rejected with 400 and nothing is saved.
    void it(`rejects ${name} with 400 INVALID_INPUT`, async () => {
      const save = mockSave();

      const response = await saveRaw(7, body, options);

      assert.equal(response.status, 400);
      assert.equal(response.body.error, "INVALID_INPUT");
      assert.equal(save.mock.callCount(), 0);
    });
  }

  // Verifies JSON null as the whole body is reported as malformed JSON.
  void it("rejects a JSON null body as malformed JSON", async () => {
    const save = mockSave();

    const response = await saveRaw(7, "null");

    assert.equal(response.status, 400);
    assert.deepEqual(response.body, { error: "INVALID_INPUT", message: "The request body contains malformed JSON." });
    assert.equal(save.mock.callCount(), 0);
  });

  // Verifies an escaped NUL or lone surrogate in the JSON is rejected before saving.
  void it("rejects a NUL or a lone surrogate sent as JSON escapes", async () => {
    const save = mockSave();

    const bodies = [String.raw`{"menu":"Soup\u0000"}`, String.raw`{"menu":"Soup \udc00"}`];
    const responses = await Promise.all(bodies.map((body) => saveRaw(7, body)));
    for (const response of responses) {
      assert.equal(response.status, 400);
      assert.deepEqual(response.body, { error: "INVALID_INPUT", message: "menu must contain valid Unicode text without null characters." });
    }
    assert.equal(save.mock.callCount(), 0);
  });

  for (const id of ["0", "-1", "abc", "1.5", "1e3", "2147483648", "%20"]) {
    // Verifies an id that is not a positive 32-bit integer is rejected with 400 and nothing is saved.
    void it(`rejects the slot id ${JSON.stringify(id)} with 400 INVALID_INPUT`, async () => {
      const save = mockSave();

      const response = await saveMenu(id, "Soup");

      assert.equal(response.status, 400);
      assert.deepEqual(response.body, { error: "INVALID_INPUT", message: "id must be a positive integer." });
      assert.equal(save.mock.callCount(), 0);
    });
  }

  // Verifies the largest PostgreSQL INTEGER id reaches the database.
  void it("accepts the slot id 2147483647", async () => {
    const save = mockSave();

    const response = await saveMenu("2147483647", "Soup");

    assert.equal(response.status, 200);
    assert.equal(save.mock.calls[0].arguments[0], 2147483647);
  });

  // Verifies a missing slot returns 404 SLOT_NOT_FOUND.
  void it("returns 404 SLOT_NOT_FOUND when the slot does not exist", async () => {
    mockSave(() => null);

    const response = await saveMenu(7, "Soup");

    assert.equal(response.status, 404);
    assert.deepEqual(response.body, { error: "SLOT_NOT_FOUND", message: "The slot does not exist." });
  });

  // Verifies a started slot returns 422 SLOT_STARTED, both for a change and for a removal.
  void it("returns 422 SLOT_STARTED when the slot has already started", async () => {
    mockSave(() => ({ started: true }));

    const responses = await Promise.all(["Soup", null].map((menu) => saveMenu(7, menu)));
    for (const response of responses) {
      assert.equal(response.status, 422);
      assert.deepEqual(response.body, { error: "SLOT_STARTED", message: "The slot has already started." });
    }
  });

  // Verifies a database failure returns 500 without exposing the database message.
  void it("returns 500 INTERNAL_ERROR without details when the database fails", async () => {
    mockSave(() => { throw new Error("password authentication failed for user mh"); });

    const response = await saveMenu(7, "Soup");

    assert.equal(response.status, 500);
    assert.deepEqual(response.body, { error: "INTERNAL_ERROR", message: "An unexpected server error occurred." });
  });

  for (const [name, cookie, status, error] of [
    ["no cookie", null, 401, "NOT_AUTHENTICATED"],
    ["a token signed with another secret", loginCookie(21, "another-secret"), 401, "NOT_AUTHENTICATED"],
    ["an expired token", loginCookie(21, testJwtSecret, { expiresIn: -10 }), 401, "NOT_AUTHENTICATED"],
    ["a token of a deleted user", deletedUser, 401, "NOT_AUTHENTICATED"],
    ["a hiker", hiker, 403, "FORBIDDEN_ROLE"],
    ["an employee who must change the temporary password", temporaryPasswordEmployee, 403, "PASSWORD_CHANGE_REQUIRED"],
  ]) {
    // Verifies only logged-in staff with a final password can save a menu.
    void it(`returns ${status} ${error} for ${name} and saves nothing`, async () => {
      const save = mockSave();

      const response = await saveMenu(7, "Soup", cookie);

      assert.equal(response.status, status);
      assert.equal(response.body.error, error);
      assert.equal(save.mock.callCount(), 0);
    });
  }
});

void describe("GET /api/v1/staff/menus service and controller integration (MH-10)", () => {
  // Verifies employees and wardens get the reusable menus in the order of the database.
  void it("returns the reusable menus to employees and wardens", async () => {
    const menus = [
      { menu: MENU, lastSlot: { id: 9, startAt: "2085-11-01T17:30:00.000Z" } },
      { menu: "Soup", lastSlot: { id: 3, startAt: "2005-01-10T11:00:00.000Z" } },
    ];
    const list = mock.method(slotRepository, "listMenus", async () => menus);

    const responses = await Promise.all([employee, warden].map(reusableMenus));
    for (const response of responses) {
      assert.equal(response.status, 200);
      assert.deepEqual(response.body, menus);
    }
    assert.equal(list.mock.callCount(), 2);
  });

  // Verifies an empty list is returned when no menu exists yet.
  void it("returns an empty list when no menu exists", async () => {
    mock.method(slotRepository, "listMenus", async () => []);

    const response = await reusableMenus(employee);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, []);
  });

  // Verifies a database failure returns 500 without exposing the database message.
  void it("returns 500 INTERNAL_ERROR without details when the database fails", async () => {
    mock.method(slotRepository, "listMenus", async () => { throw new Error("relation slot does not exist"); });

    const response = await reusableMenus(warden);

    assert.equal(response.status, 500);
    assert.deepEqual(response.body, { error: "INTERNAL_ERROR", message: "An unexpected server error occurred." });
  });

  for (const [name, cookie, status, error] of [
    ["no cookie", null, 401, "NOT_AUTHENTICATED"],
    ["a token of a deleted user", deletedUser, 401, "NOT_AUTHENTICATED"],
    ["a hiker", hiker, 403, "FORBIDDEN_ROLE"],
    ["an employee who must change the temporary password", temporaryPasswordEmployee, 403, "PASSWORD_CHANGE_REQUIRED"],
  ]) {
    // Verifies only logged-in staff with a final password can read the reusable menus.
    void it(`returns ${status} ${error} for ${name}`, async () => {
      const list = mock.method(slotRepository, "listMenus", async () => []);

      const response = await reusableMenus(cookie);

      assert.equal(response.status, status);
      assert.equal(response.body.error, error);
      assert.equal(list.mock.callCount(), 0);
    });
  }
});

void describe("GET /api/v1/slots/:id menu field service and controller integration (MH-10)", () => {
  const slot = (menu) => ({
    id: 7,
    startAt: "2085-06-01T10:00:00.000Z",
    endAt: "2085-06-01T12:00:00.000Z",
    totalSeats: 4,
    tables: [{ id: 70, tableNumber: 1, seats: 4, freeSeats: 4 }],
    menu,
  });

  // Verifies staff read the saved menu in the slot details.
  void it("returns the menu in the slot details", async () => {
    mock.method(slotRepository, "getSlotById", async () => slot(MENU));

    const response = await send("GET", "/slots/7", { cookie: employee });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, slot(MENU));
  });

  // Verifies the slot details contain menu: null when no menu is defined.
  void it("returns menu null when the slot has no menu", async () => {
    mock.method(slotRepository, "getSlotById", async () => slot(null));

    const response = await send("GET", "/slots/7", { cookie: warden });

    assert.equal(response.status, 200);
    assert.ok(Object.hasOwn(response.body, "menu"));
    assert.equal(response.body.menu, null);
  });
});
