import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import pool from "../../../src/database/connection.js";
import { getSlotById, listMenus, updateSlotMenu } from "../../../src/services/slot.service.js";
import { hashPassword } from "../../../src/utils/cryptoUtils.js";

const CREATOR_EMAIL_PATTERN = "menu-repo-%@example.com";
const MENU = "**Dinner**\n- Barley soup\n- Venison stew\n  - *with polenta*\n- Blueberry tart";
const MISSING_SLOT_ID = 2147483647;
let creatorId;

async function clearMenuSlots() {
  await pool.query(
    "DELETE FROM slot WHERE created_by IN (SELECT id FROM app_user WHERE email LIKE $1)",
    [CREATOR_EMAIL_PATTERN],
  );
}

async function insertSlot(startAt, menu = null, hours = 2) {
  const { rows: [slot] } = await pool.query(
    `INSERT INTO slot (start_at, end_at, created_by, menu)
     VALUES ($1::timestamptz, $1::timestamptz + make_interval(hours => $2), $3, $4)
     RETURNING id, start_at`,
    [startAt, hours, creatorId, menu],
  );
  return { id: slot.id, startAt: slot.start_at.toISOString() };
}

async function insertSlotFromNow(startOffset, endOffset, menu = null) {
  const { rows: [slot] } = await pool.query(
    `INSERT INTO slot (start_at, end_at, created_by, menu)
     VALUES (now() + $1::interval, now() + $2::interval, $3, $4)
     RETURNING id`,
    [startOffset, endOffset, creatorId, menu],
  );
  return slot.id;
}

async function storedMenu(slotId) {
  const { rows: [slot] } = await pool.query("SELECT menu FROM slot WHERE id = $1", [slotId]);
  return slot.menu;
}

async function menusOf(slots) {
  const ids = new Set(slots.map(({ id }) => id));
  return (await listMenus()).filter(({ lastSlot }) => ids.has(lastSlot.id));
}

async function waitUntilBlockedBy(pid) {
  // Poll sequentially so each attempt observes PostgreSQL after the preceding query and delay.
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const { rows: [{ waiting }] } = await pool.query(
      "SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))",
      [pid],
    );
    if (waiting > 0) return;
    await sleep(10);
  }
  throw new Error("The menu save never waited for the slot lock.");
}

before(async () => {
  await clearMenuSlots();
  await pool.query("DELETE FROM app_user WHERE email LIKE $1", [CREATOR_EMAIL_PATTERN]);
  const { hash, salt } = hashPassword("MenuCreator123!");
  const { rows: [user] } = await pool.query(
    `INSERT INTO app_user (email, password_hash, salt, first_name, last_name, role)
     VALUES ($1, $2, $3, 'Menu', 'Creator', 'employee') RETURNING id`,
    [`menu-repo-${randomUUID()}@example.com`, hash, salt],
  );
  creatorId = user.id;
});

beforeEach(async () => {
  await clearMenuSlots();
});

after(async () => {
  await clearMenuSlots();
  await pool.query("DELETE FROM app_user WHERE email LIKE $1", [CREATOR_EMAIL_PATTERN]);
  await pool.end();
});

void describe("updateSlotMenu repository and service integration (MH-10)", () => {
  // Verifies a Markdown menu is saved trimmed, with its formatting, and shown in the slot details.
  void it("saves a Markdown menu and returns it in the slot details", async () => {
    const slot = await insertSlot("2085-03-02T10:00:00Z");

    assert.deepEqual(await updateSlotMenu(slot.id, ` \n${MENU}\n\t`), { slotId: slot.id, menu: MENU });
    assert.equal(await storedMenu(slot.id), MENU);
    assert.equal((await getSlotById(slot.id)).menu, MENU);
  });

  // Verifies a new text replaces the previous menu of the slot.
  void it("replaces the previous menu when it is changed", async () => {
    const slot = await insertSlot("2085-03-03T10:00:00Z", "Soup");

    assert.deepEqual(await updateSlotMenu(slot.id, "Pasta"), { slotId: slot.id, menu: "Pasta" });
    assert.equal(await storedMenu(slot.id), "Pasta");
  });

  // Verifies null and a whitespace-only text both remove the menu from the database.
  void it("removes the menu for null and for a whitespace-only text", async () => {
    const first = await insertSlot("2085-03-04T10:00:00Z", "Soup");
    const second = await insertSlot("2085-03-04T18:00:00Z", "Stew");

    assert.deepEqual(await updateSlotMenu(first.id, null), { slotId: first.id, menu: null });
    assert.deepEqual(await updateSlotMenu(second.id, " \n\t "), { slotId: second.id, menu: null });
    assert.equal(await storedMenu(first.id), null);
    assert.equal(await storedMenu(second.id), null);
    assert.equal((await getSlotById(first.id)).menu, null);
  });

  // Verifies removing a menu that was never set is accepted.
  void it("accepts removing the menu of a slot without a menu", async () => {
    const slot = await insertSlot("2085-03-05T10:00:00Z");

    assert.deepEqual(await updateSlotMenu(slot.id, null), { slotId: slot.id, menu: null });
  });

  // Verifies that editing a menu shared by two slots changes only the slot being edited (issue #59).
  void it("changes only the edited slot when two slots have the same menu", async () => {
    const edited = await insertSlot("2085-03-06T10:00:00Z", MENU);
    const other = await insertSlot("2085-03-07T10:00:00Z", MENU);

    await updateSlotMenu(edited.id, `${MENU}\n- Apple strudel`);

    assert.equal(await storedMenu(edited.id), `${MENU}\n- Apple strudel`);
    assert.equal(await storedMenu(other.id), MENU);
  });

  // Verifies that removing a menu shared by two slots removes it from the edited slot only (issue #59).
  void it("removes the menu of the edited slot only when two slots have the same menu", async () => {
    const edited = await insertSlot("2085-03-08T10:00:00Z", MENU);
    const other = await insertSlot("2085-03-09T10:00:00Z", MENU);

    await updateSlotMenu(edited.id, null);

    assert.equal(await storedMenu(edited.id), null);
    assert.equal(await storedMenu(other.id), MENU);
  });

  // Verifies the menu of a past slot cannot be changed or removed (issue #59).
  void it("keeps the menu of a past slot fixed", async () => {
    const slot = await insertSlot("2005-03-10T10:00:00Z", "Soup");

    await assert.rejects(updateSlotMenu(slot.id, "Pasta"), { statusCode: 422, code: "SLOT_STARTED" });
    await assert.rejects(updateSlotMenu(slot.id, null), { statusCode: 422, code: "SLOT_STARTED" });
    assert.equal(await storedMenu(slot.id), "Soup");
  });

  // Verifies a past slot without a menu cannot get one afterwards.
  void it("does not add a menu to a past slot without one", async () => {
    const slot = await insertSlot("2005-03-11T10:00:00Z");

    await assert.rejects(updateSlotMenu(slot.id, "Soup"), { code: "SLOT_STARTED" });
    assert.equal(await storedMenu(slot.id), null);
  });

  // Verifies the menu is locked as soon as the meal starts, even while the slot is still running.
  void it("rejects changes once the slot has started, while it is still running", async () => {
    const slotId = await insertSlotFromNow("-1 minute", "1 hour", "Soup");

    await assert.rejects(updateSlotMenu(slotId, "Pasta"), { code: "SLOT_STARTED" });
    assert.equal(await storedMenu(slotId), "Soup");
  });

  // Verifies there is no booking-style two-hour cutoff: a slot starting in a few minutes can still be edited.
  void it("accepts changes to a slot that starts in a few minutes", async () => {
    const slotId = await insertSlotFromNow("5 minutes", "1 hour", "Soup");

    assert.deepEqual(await updateSlotMenu(slotId, "Pasta"), { slotId, menu: "Pasta" });
    assert.equal(await storedMenu(slotId), "Pasta");
  });

  // Verifies a slot id that does not exist is reported as not found.
  void it("reports SLOT_NOT_FOUND for a slot that does not exist", async () => {
    await assert.rejects(updateSlotMenu(MISSING_SLOT_ID, "Soup"), { statusCode: 404, code: "SLOT_NOT_FOUND" });
    const { rows } = await pool.query("SELECT id FROM slot WHERE id = $1", [MISSING_SLOT_ID]);
    assert.equal(rows.length, 0);
  });

  // Verifies the VARCHAR(5000) column stores the longest menu the service accepts.
  void it("stores 5,000 code points, including emoji and combining accents", async () => {
    const emojiSlot = await insertSlot("2085-03-12T10:00:00Z");
    const accentSlot = await insertSlot("2085-03-12T18:00:00Z");
    const emojiMenu = "🍲".repeat(5000);
    const accentMenu = "é".repeat(2500);

    await updateSlotMenu(emojiSlot.id, emojiMenu);
    await updateSlotMenu(accentSlot.id, accentMenu);

    const { rows } = await pool.query(
      "SELECT id, menu, char_length(menu) AS length FROM slot WHERE id = ANY($1::int[]) ORDER BY id",
      [[emojiSlot.id, accentSlot.id]],
    );
    assert.deepEqual(rows.map(({ menu, length }) => ({ menu, length })), [
      { menu: emojiMenu, length: 5000 },
      { menu: accentMenu, length: 5000 },
    ]);
  });

  // Verifies an invalid menu leaves the saved menu untouched.
  void it("keeps the saved menu when the new one is invalid", async () => {
    const slot = await insertSlot("2085-03-13T10:00:00Z", "Soup");

    const invalidMenus = ["a".repeat(5001), "Pasta\u0000", "Pasta\uD800", 42, undefined];
    await Promise.all(invalidMenus.map((menu) =>
      assert.rejects(updateSlotMenu(slot.id, menu), { statusCode: 400, code: "INVALID_INPUT" }),
    ));
    assert.equal(await storedMenu(slot.id), "Soup");
  });

  // Verifies Markdown, quotes and HTML are stored as plain text without changes.
  void it("stores quotes, backslashes and HTML exactly as sent", async () => {
    const slot = await insertSlot("2085-03-14T10:00:00Z");
    const menu = "**Chef's** \"special\" \\ <script>alert(1)</script>\n- 10% off; DROP TABLE slot; --";

    await updateSlotMenu(slot.id, menu);

    assert.equal(await storedMenu(slot.id), menu);
  });

  // Verifies a save that waits for the slot lock while the slot starts is rejected, using the clock after the lock.
  void it("rejects a save that waited for the slot lock while the slot started", async () => {
    const slotId = await insertSlotFromNow("2 seconds", "1 hour", "Soup");
    const holder = await pool.connect();
    try {
      await holder.query("BEGIN");
      await holder.query("SELECT id FROM slot WHERE id = $1 FOR UPDATE", [slotId]);
      const { rows: [{ pid }] } = await holder.query("SELECT pg_backend_pid() AS pid");

      const save = updateSlotMenu(slotId, "Pasta");
      save.catch(() => {});
      await waitUntilBlockedBy(pid);
      const { rows: [{ wait }] } = await holder.query(
        "SELECT GREATEST(0, EXTRACT(EPOCH FROM start_at - clock_timestamp()) * 1000)::int + 50 AS wait FROM slot WHERE id = $1",
        [slotId],
      );
      await sleep(wait);
      await holder.query("COMMIT");

      await assert.rejects(save, { statusCode: 422, code: "SLOT_STARTED" });
    } finally {
      holder.release();
    }
    assert.equal(await storedMenu(slotId), "Soup");
  });

  // Verifies a save that waited for the slot lock is applied after the other transaction, and the later save wins.
  void it("applies a save after waiting for the slot lock when the slot has not started", async () => {
    const slot = await insertSlot("2085-03-15T10:00:00Z", "Soup");
    const holder = await pool.connect();
    try {
      await holder.query("BEGIN");
      await holder.query("SELECT id FROM slot WHERE id = $1 FOR UPDATE", [slot.id]);
      const { rows: [{ pid }] } = await holder.query("SELECT pg_backend_pid() AS pid");

      const save = updateSlotMenu(slot.id, "Pasta");
      save.catch(() => {});
      await waitUntilBlockedBy(pid);
      await holder.query("UPDATE slot SET menu = 'Stew' WHERE id = $1", [slot.id]);
      await holder.query("COMMIT");

      assert.deepEqual(await save, { slotId: slot.id, menu: "Pasta" });
    } finally {
      holder.release();
    }
    assert.equal(await storedMenu(slot.id), "Pasta");
  });
});

void describe("listMenus repository and service integration (MH-10)", () => {
  // Verifies each menu text appears once with its latest slot, newest first, with past slots included and empty slots skipped.
  void it("lists each menu once with its latest slot, newest first", async () => {
    const tag = randomUUID();
    const alpine = `**Alpine** ${tag}`;
    const pizza = `*Pizza* ${tag}`;
    const old = `- Old soup ${tag}`;
    const alpineLatest = await insertSlot("2085-04-03T10:00:00Z", alpine);
    const alpineEarlier = await insertSlot("2085-04-01T10:00:00Z", alpine);
    const alpinePast = await insertSlot("2005-04-01T10:00:00Z", alpine);
    const pizzaSlot = await insertSlot("2085-04-02T10:00:00Z", pizza);
    const oldSlot = await insertSlot("2005-04-02T10:00:00Z", old);
    const empty = await insertSlot("2085-04-04T10:00:00Z");

    assert.deepEqual(await menusOf([alpineLatest, alpineEarlier, alpinePast, pizzaSlot, oldSlot, empty]), [
      { menu: alpine, lastSlot: alpineLatest },
      { menu: pizza, lastSlot: pizzaSlot },
      { menu: old, lastSlot: oldSlot },
    ]);
  });

  // Verifies two menus are the same only if their text is exactly the same.
  void it("keeps menus that differ only by case, spaces or accents apart", async () => {
    const tag = randomUUID();
    const texts = [`Soup ${tag}`, `soup ${tag}`, `Soup  ${tag}`, `Soüp ${tag}`, `Soüp ${tag}`];
    const slots = await Promise.all(texts.map((menu, index) =>
      insertSlot(`2085-05-0${index + 1}T10:00:00Z`, menu),
    ));

    const menus = await menusOf(slots);

    assert.equal(menus.length, texts.length);
    assert.deepEqual(menus.map(({ menu }) => menu), [...texts].reverse());
  });

  // Verifies that when the latest slot of a menu gets a new text, the old text points to its previous slot.
  void it("moves a menu to its previous slot when the latest slot is changed", async () => {
    const tag = randomUUID();
    const original = `Barley soup ${tag}`;
    const earlier = await insertSlot("2085-06-01T10:00:00Z", original);
    const latest = await insertSlot("2085-06-08T10:00:00Z", original);

    await updateSlotMenu(latest.id, `${original}\n- with bread`);

    assert.deepEqual(await menusOf([earlier, latest]), [
      { menu: `${original}\n- with bread`, lastSlot: latest },
      { menu: original, lastSlot: earlier },
    ]);
  });

  // Verifies that a menu removed from every slot no longer appears in the list.
  void it("drops a menu once no slot uses it anymore", async () => {
    const menu = `Polenta ${randomUUID()}`;
    const first = await insertSlot("2085-06-10T10:00:00Z", menu);
    const second = await insertSlot("2085-06-11T10:00:00Z", menu);

    await updateSlotMenu(first.id, null);
    assert.deepEqual(await menusOf([first, second]), [{ menu, lastSlot: second }]);

    await updateSlotMenu(second.id, " ");
    assert.deepEqual(await menusOf([first, second]), []);
  });

  // Verifies a saved menu can be found in the list exactly as it was stored after trimming.
  void it("lists a saved menu as it was stored after trimming", async () => {
    const menu = `${MENU}\n${randomUUID()}`;
    const slot = await insertSlot("2085-06-12T10:00:00Z");

    await updateSlotMenu(slot.id, `\n  ${menu}  \n`);

    assert.deepEqual(await menusOf([slot]), [{ menu, lastSlot: slot }]);
  });

  // Verifies that between two slots with the same start and menu, the one with the higher id is the last slot.
  void it("uses the higher slot id when two slots of a menu start at the same time", async () => {
    const menu = `Stew ${randomUUID()}`;
    const first = await insertSlot("2085-06-13T10:00:00Z", menu);
    const second = await insertSlot("2085-06-13T10:00:00Z", menu);

    assert.ok(second.id > first.id);
    assert.deepEqual(await menusOf([first, second]), [{ menu, lastSlot: second }]);
  });

  // Verifies the start of the last slot is an ISO string in UTC with milliseconds.
  void it("returns startAt as an ISO UTC string", async () => {
    const slot = await insertSlot("2085-07-01T12:00:00+02:00", `Gnocchi ${randomUUID()}`);

    const [{ lastSlot }] = await menusOf([slot]);

    assert.equal(lastSlot.startAt, "2085-07-01T10:00:00.000Z");
  });
});
