import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import slotRepository from "../../../src/database/slot.repository.js";
import { listMenusController, updateSlotMenuController } from "../../../src/controllers/slot.controllers.js";

const MENU = "**Dinner**\n- Barley soup\n- Venison stew\n  - *with polenta*\n- Blueberry tart";

function mockResponse() {
  return { json: mock.fn((body) => body), status: mock.fn(function () { return this; }) };
}

function saveMenu(id, body) {
  const response = mockResponse();
  return { response, result: updateSlotMenuController({ params: { id }, body }, response) };
}

void describe("updateSlotMenuController_unit (MH-10)", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  // Verifies a valid request saves the menu of the slot in the path and answers with { slotId, menu }.
  void it("saves the menu of the slot in the path and returns { slotId, menu }", async () => {
    const update = mock.method(slotRepository, "updateSlotMenu", async (slotId, menu) => ({ slotId, menu }));
    const { response, result } = saveMenu("7", { menu: MENU });

    await result;

    assert.deepEqual(update.mock.calls[0].arguments, [7, MENU]);
    assert.equal(response.json.mock.callCount(), 1);
    assert.deepEqual(response.json.mock.calls[0].arguments[0], { slotId: 7, menu: MENU });
    assert.equal(response.status.mock.callCount(), 0);
  });

  // Verifies the path id is passed to the service as a number, not as the path string.
  void it("converts the path id to a number", async () => {
    const update = mock.method(slotRepository, "updateSlotMenu", async (slotId, menu) => ({ slotId, menu }));

    await saveMenu("42", { menu: "Soup" }).result;

    assert.equal(update.mock.calls[0].arguments[0], 42);
    assert.equal(typeof update.mock.calls[0].arguments[0], "number");
  });

  // Verifies the largest PostgreSQL INTEGER is still a valid slot id.
  void it("accepts the largest positive 32-bit id", async () => {
    const update = mock.method(slotRepository, "updateSlotMenu", async (slotId, menu) => ({ slotId, menu }));

    await saveMenu("2147483647", { menu: "Soup" }).result;

    assert.equal(update.mock.calls[0].arguments[0], 2147483647);
  });

  // Verifies a null menu is passed on, so the menu of the slot is removed.
  void it("passes a null menu on to remove the menu", async () => {
    const update = mock.method(slotRepository, "updateSlotMenu", async (slotId, menu) => ({ slotId, menu }));
    const { response, result } = saveMenu("7", { menu: null });

    await result;

    assert.deepEqual(update.mock.calls[0].arguments, [7, null]);
    assert.deepEqual(response.json.mock.calls[0].arguments[0], { slotId: 7, menu: null });
  });

  for (const id of ["0", "-1", "1.5", "abc", "7abc", "1e3", "0x10", " 7", "+7", "", "2147483648", "99999999999999999999"]) {
    // Verifies an id that is not a positive 32-bit integer is rejected with 400 before the database is used.
    void it(`rejects the id ${JSON.stringify(id)} with 400 INVALID_INPUT`, async () => {
      const update = mock.method(slotRepository, "updateSlotMenu");
      const { response, result } = saveMenu(id, { menu: "Soup" });

      await assert.rejects(result, { statusCode: 400, code: "INVALID_INPUT", message: "id must be a positive integer." });
      assert.equal(update.mock.callCount(), 0);
      assert.equal(response.json.mock.callCount(), 0);
    });
  }

  // Verifies the id is checked before the body, so a bad id and a bad menu report the id.
  void it("reports the invalid id before the invalid menu", async () => {
    await assert.rejects(saveMenu("abc", { menu: 12 }).result, { code: "INVALID_INPUT", message: "id must be a positive integer." });
  });

  // Verifies a request without a body is answered with 400 and nothing is written.
  void it("rejects a request without a body with 400 INVALID_INPUT", async () => {
    const update = mock.method(slotRepository, "updateSlotMenu");

    await assert.rejects(saveMenu("7", undefined).result, { statusCode: 400, code: "INVALID_INPUT" });
    assert.equal(update.mock.callCount(), 0);
  });

  // Verifies a body without the menu field is answered with 400 and nothing is written.
  void it("rejects a body without the menu field with 400 INVALID_INPUT", async () => {
    const update = mock.method(slotRepository, "updateSlotMenu");

    await assert.rejects(saveMenu("7", { text: "Soup" }).result, { statusCode: 400, code: "INVALID_INPUT" });
    assert.equal(update.mock.callCount(), 0);
  });

  // Verifies a missing slot is reported as 404 SLOT_NOT_FOUND and no response is written.
  void it("forwards 404 SLOT_NOT_FOUND when the slot does not exist", async () => {
    mock.method(slotRepository, "updateSlotMenu", async () => null);
    const { response, result } = saveMenu("7", { menu: "Soup" });

    await assert.rejects(result, { statusCode: 404, code: "SLOT_NOT_FOUND" });
    assert.equal(response.json.mock.callCount(), 0);
  });

  // Verifies a slot that has already started is reported as 422 SLOT_STARTED and no response is written.
  void it("forwards 422 SLOT_STARTED when the slot has already started", async () => {
    mock.method(slotRepository, "updateSlotMenu", async () => ({ started: true }));
    const { response, result } = saveMenu("7", { menu: "Soup" });

    await assert.rejects(result, { statusCode: 422, code: "SLOT_STARTED" });
    assert.equal(response.json.mock.callCount(), 0);
  });

  // Verifies an unexpected database error reaches the error handler unchanged.
  void it("forwards an unexpected database error unchanged", async () => {
    const failure = new Error("connection lost");
    mock.method(slotRepository, "updateSlotMenu", async () => { throw failure; });

    await assert.rejects(saveMenu("7", { menu: "Soup" }).result, (error) => error === failure);
  });
});

void describe("listMenusController_unit (MH-10)", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  // Verifies the reusable menus are returned as they come from the database, in the same order.
  void it("returns the reusable menus in the order of the database", async () => {
    const menus = [
      { menu: MENU, lastSlot: { id: 9, startAt: "2085-11-01T17:30:00.000Z" } },
      { menu: "Soup", lastSlot: { id: 4, startAt: "2085-10-01T11:00:00.000Z" } },
    ];
    const list = mock.method(slotRepository, "listMenus", async () => menus);
    const response = mockResponse();

    await listMenusController({}, response);

    assert.equal(list.mock.callCount(), 1);
    assert.deepEqual(response.json.mock.calls[0].arguments[0], menus);
    assert.equal(response.status.mock.callCount(), 0);
  });

  // Verifies an empty list is returned when no menu has been defined yet.
  void it("returns an empty list when no menu exists", async () => {
    mock.method(slotRepository, "listMenus", async () => []);
    const response = mockResponse();

    await listMenusController({}, response);

    assert.deepEqual(response.json.mock.calls[0].arguments[0], []);
  });

  // Verifies a database error reaches the error handler and no response is written.
  void it("forwards a database error and writes no response", async () => {
    const failure = new Error("connection lost");
    mock.method(slotRepository, "listMenus", async () => { throw failure; });
    const response = mockResponse();

    await assert.rejects(listMenusController({}, response), (error) => error === failure);
    assert.equal(response.json.mock.callCount(), 0);
  });
});
