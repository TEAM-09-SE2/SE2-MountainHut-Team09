import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import slotRepository from "../../../src/database/slot.repository.js";
import { listMenus, updateSlotMenu } from "../../../src/services/slot.service.js";

const MENU = "**Dinner**\n- Barley soup\n- Venison stew\n  - *with polenta*\n- Blueberry tart";

function mockSave() {
  return mock.method(slotRepository, "updateSlotMenu", async (slotId, menu) => ({ slotId, menu }));
}

async function assertRejectedMenu(menu) {
  const update = mock.method(slotRepository, "updateSlotMenu");
  await assert.rejects(updateSlotMenu(7, menu), { name: "BadRequestError", statusCode: 400, code: "INVALID_INPUT" });
  assert.equal(update.mock.callCount(), 0);
}

void describe("updateSlotMenu_unit (MH-10)", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  // Verifies the Markdown of the menu (bold, italic, list, indented sub-items) reaches the database unchanged.
  void it("saves the Markdown formatting exactly as written", async () => {
    const update = mockSave();

    assert.deepEqual(await updateSlotMenu(7, MENU), { slotId: 7, menu: MENU });
    assert.deepEqual(update.mock.calls[0].arguments, [7, MENU]);
  });

  // Verifies blank lines and Windows line breaks inside the menu are kept.
  void it("keeps blank lines and CRLF line breaks inside the menu", async () => {
    const update = mockSave();
    const menu = "**Lunch**\r\n- Soup\r\n\r\n**Dinner**\r\n- Stew";

    await updateSlotMenu(7, `\r\n${menu}\r\n`);

    assert.equal(update.mock.calls[0].arguments[1], menu);
  });

  // Verifies Unicode spaces around the menu are trimmed too, not only ASCII spaces.
  void it("trims Unicode spaces around the menu", async () => {
    const update = mockSave();

    await updateSlotMenu(7, "\u00a0\u2003\ufeffSoup\u2028\t");

    assert.equal(update.mock.calls[0].arguments[1], "Soup");
  });

  // Verifies an empty string removes the menu, like null.
  void it("removes the menu for an empty string", async () => {
    const update = mockSave();

    assert.deepEqual(await updateSlotMenu(7, ""), { slotId: 7, menu: null });
    assert.deepEqual(update.mock.calls[0].arguments, [7, null]);
  });

  // Verifies HTML is stored as plain text, since only the frontend decides what to render.
  void it("stores HTML as plain text without changing it", async () => {
    const update = mockSave();
    const menu = "<script>alert(1)</script> **Soup** <b>bread</b>";

    await updateSlotMenu(7, menu);

    assert.equal(update.mock.calls[0].arguments[1], menu);
  });

  // Verifies the limit is exactly 5,000 characters for plain ASCII text.
  void it("accepts 5,000 ASCII characters and rejects 5,001", async () => {
    const update = mockSave();

    await updateSlotMenu(7, "a".repeat(5000));
    await assert.rejects(updateSlotMenu(7, "a".repeat(5001)), {
      statusCode: 400,
      code: "INVALID_INPUT",
      message: "menu must contain at most 5000 characters after trimming.",
    });
    assert.equal(update.mock.callCount(), 1);
  });

  // Verifies the whitespace around the menu does not count towards the limit.
  void it("does not count the trimmed whitespace towards the limit", async () => {
    const update = mockSave();

    await updateSlotMenu(7, `${" ".repeat(100)}${"a".repeat(5000)}\n\n\n`);

    assert.equal(update.mock.calls[0].arguments[1].length, 5000);
  });

  // Verifies the limit counts Unicode code points, so a letter with a combining accent counts as two.
  void it("counts a combining accent as its own code point", async () => {
    const update = mockSave();
    const accented = "é";

    await updateSlotMenu(7, accented.repeat(2500));
    await assert.rejects(updateSlotMenu(7, `${accented.repeat(2500)}a`), { statusCode: 400, code: "INVALID_INPUT" });
    assert.equal(update.mock.callCount(), 1);
  });

  // Verifies an emoji written with two UTF-16 units counts as one code point, not two.
  void it("counts an emoji outside the BMP as one code point", async () => {
    const update = mockSave();
    const menu = `${"🥾".repeat(4999)}a`;

    await updateSlotMenu(7, menu);

    assert.equal(menu.length, 9999);
    assert.equal(update.mock.calls[0].arguments[1], menu);
  });

  for (const menu of [undefined, 0, 12, true, false, [], ["Soup"], {}, { text: "Soup" }]) {
    // Verifies a menu that is neither a string nor null is rejected before the database is used.
    void it(`rejects the menu ${JSON.stringify(menu) ?? "undefined"} with 400 INVALID_INPUT`, async () => {
      await assertRejectedMenu(menu);
    });
  }

  // Verifies the type check returns the documented message.
  void it("explains that the menu must be a string or null", async () => {
    await assert.rejects(updateSlotMenu(7, 12), { message: "menu must be a string or null." });
  });

  for (const [name, menu] of [
    ["a NUL at the start", "\u0000Soup"],
    ["a NUL inside", "Soup\u0000bread"],
    ["only a NUL between spaces", "  \u0000  "],
    ["an unpaired high surrogate inside", "Soup \uD83E bread"],
    ["an unpaired low surrogate at the start", "\uDD7E Soup"],
  ]) {
    // Verifies text PostgreSQL cannot store as UTF-8 is rejected before the database is used.
    void it(`rejects a menu with ${name}`, async () => {
      await assertRejectedMenu(menu);
    });
  }

  // Verifies the Unicode check returns the documented message.
  void it("explains that the menu must be valid Unicode without NUL characters", async () => {
    await assert.rejects(updateSlotMenu(7, "Soup\u0000"), { message: "menu must contain valid Unicode text without null characters." });
  });

  // Verifies the slot id is passed to the database unchanged.
  void it("passes the slot id unchanged", async () => {
    const update = mockSave();

    await updateSlotMenu(2147483647, "Soup");

    assert.equal(update.mock.calls[0].arguments[0], 2147483647);
  });

  // Verifies a missing slot becomes 404 SLOT_NOT_FOUND with the documented message.
  void it("throws 404 SLOT_NOT_FOUND when the slot does not exist", async () => {
    mock.method(slotRepository, "updateSlotMenu", async () => null);

    await assert.rejects(updateSlotMenu(7, "Soup"), {
      name: "NotFoundError",
      statusCode: 404,
      code: "SLOT_NOT_FOUND",
      message: "The slot does not exist.",
    });
  });

  // Verifies a started slot becomes 422 SLOT_STARTED, also when the menu is being removed.
  void it("throws 422 SLOT_STARTED when the slot has started, also for a removal", async () => {
    mock.method(slotRepository, "updateSlotMenu", async () => ({ started: true }));

    await Promise.all(["Soup", null].map((menu) =>
      assert.rejects(updateSlotMenu(7, menu), {
        name: "UnprocessableEntityError",
        statusCode: 422,
        code: "SLOT_STARTED",
        message: "The slot has already started.",
      }),
    ));
  });

  // Verifies an unexpected database error is not wrapped or hidden.
  void it("rethrows a database error unchanged", async () => {
    const failure = new Error("deadlock detected");
    mock.method(slotRepository, "updateSlotMenu", async () => { throw failure; });

    await assert.rejects(updateSlotMenu(7, "Soup"), (error) => error === failure);
  });
});

void describe("listMenus_unit (MH-10)", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  // Verifies the list of reusable menus is returned exactly as the database gives it.
  void it("returns the menus from the database unchanged", async () => {
    const menus = [
      { menu: MENU, lastSlot: { id: 9, startAt: "2085-11-01T17:30:00.000Z" } },
      { menu: "Soup", lastSlot: { id: 3, startAt: "2005-01-10T11:00:00.000Z" } },
    ];
    const list = mock.method(slotRepository, "listMenus", async () => menus);

    assert.deepEqual(await listMenus(), menus);
    assert.equal(list.mock.callCount(), 1);
  });

  // Verifies an empty list is returned when no slot has a menu.
  void it("returns an empty list when no menu exists", async () => {
    mock.method(slotRepository, "listMenus", async () => []);

    assert.deepEqual(await listMenus(), []);
  });

  // Verifies a database error is passed on.
  void it("rethrows a database error", async () => {
    const failure = new Error("connection lost");
    mock.method(slotRepository, "listMenus", async () => { throw failure; });

    await assert.rejects(listMenus(), (error) => error === failure);
  });
});
