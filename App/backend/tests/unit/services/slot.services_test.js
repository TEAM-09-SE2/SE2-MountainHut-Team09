import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import slotRepository from "../../../src/database/slot.repository.js";
import { createSlot, copySlot, copyWeek, getSlotById, updateSlotMenu } from "../../../src/services/slot.service.js";

void describe("slotService unit", () => {
  void describe("createSlot", () => {
    void it("returns created slot on success", async () => {
      const mockSlot = { id: 1, startAt: "2026-11-01T12:00:00Z", endAt: "2026-11-01T13:00:00Z", totalSeats: 4, tables: [] };
      const originalCreate = slotRepository.createSlot;
      slotRepository.createSlot = async () => ({ overlap: false, slot: mockSlot });

      try {
        const result = await createSlot({ startAt: "2026-11-01T12:00:00Z", endAt: "2026-11-01T13:00:00Z", tables: [] }, 1);
        assert.deepEqual(result, mockSlot);
      } finally {
        slotRepository.createSlot = originalCreate;
      }
    });

    void it("throws ConflictError (SLOT_OVERLAP) when slot overlaps", async () => {
      const originalCreate = slotRepository.createSlot;
      slotRepository.createSlot = async () => ({ overlap: true });

      try {
        await assert.rejects(
          async () => createSlot({ startAt: "2026-11-01T12:00:00Z", endAt: "2026-11-01T13:00:00Z", tables: [] }, 1),
          (err) => err.code === "SLOT_OVERLAP"
        );
      } finally {
        slotRepository.createSlot = originalCreate;
      }
    });

    void it("propagates unexpected repository errors", async () => {
      const originalCreate = slotRepository.createSlot;
      slotRepository.createSlot = async () => { throw new Error("Database error"); };

      try {
        await assert.rejects(
          async () => createSlot({ startAt: "2026-11-01T12:00:00Z", endAt: "2026-11-01T13:00:00Z", tables: [] }, 1),
          (err) => err.message === "Database error"
        );
      } finally {
        slotRepository.createSlot = originalCreate;
      }
    });
  });

  void describe("copySlot", () => {
    void it("returns copied slot on success", async () => {
      const mockSlot = { id: 2, totalSeats: 8, tables: [] };
      const originalCopy = slotRepository.copySlot;
      slotRepository.copySlot = async () => ({ overlap: false, sourceNotFound: false, slot: mockSlot });

      try {
        const result = await copySlot({ startAt: "2026-11-01T13:00:00Z", endAt: "2026-11-01T14:00:00Z", copyTablesFromSlotId: 1 }, 1);
        assert.deepEqual(result, mockSlot);
      } finally {
        slotRepository.copySlot = originalCopy;
      }
    });

    void it("throws NotFoundError (SLOT_NOT_FOUND) when source slot does not exist", async () => {
      const originalCopy = slotRepository.copySlot;
      slotRepository.copySlot = async () => ({ overlap: false, sourceNotFound: true });

      try {
        await assert.rejects(
          async () => copySlot({ startAt: "2026-11-01T13:00:00Z", endAt: "2026-11-01T14:00:00Z", copyTablesFromSlotId: 99 }, 1),
          (err) => err.code === "SLOT_NOT_FOUND"
        );
      } finally {
        slotRepository.copySlot = originalCopy;
      }
    });

    void it("throws ConflictError (SLOT_OVERLAP) when target slot overlaps", async () => {
      const originalCopy = slotRepository.copySlot;
      slotRepository.copySlot = async () => ({ overlap: true });

      try {
        await assert.rejects(
          async () => copySlot({ startAt: "2026-11-01T13:00:00Z", endAt: "2026-11-01T14:00:00Z", copyTablesFromSlotId: 1 }, 1),
          (err) => err.code === "SLOT_OVERLAP"
        );
      } finally {
        slotRepository.copySlot = originalCopy;
      }
    });
  });

  void describe("getSlotById", () => {
    void it("returns slot details on success", async () => {
      const mockSlot = { id: 1, tables: [] };
      const originalGet = slotRepository.getSlotById;
      slotRepository.getSlotById = async () => mockSlot;

      try {
        const result = await getSlotById(1);
        assert.deepEqual(result, mockSlot);
      } finally {
        slotRepository.getSlotById = originalGet;
      }
    });

    void it("throws NotFoundError (SLOT_NOT_FOUND) when slot does not exist", async () => {
      const originalGet = slotRepository.getSlotById;
      slotRepository.getSlotById = async () => null;

      try {
        await assert.rejects(
          async () => getSlotById(999),
          (err) => err.code === "SLOT_NOT_FOUND"
        );
      } finally {
        slotRepository.getSlotById = originalGet;
      }
    });
  });

//MH-09 helpers, at module level so the copyWeek tests share them
const copyWeekInput = (overrides = {}) => ({
  sourceWeekStart: "2026-11-02",
  targetWeekStart: "2026-11-09",
  weeks: 1,
  copyMenus: false,
  ...overrides,
});

const okCopyResult = { createdSlots: [], replacedSlots: 0 };

//The service must answer 422 without calling the repository
async function assertRejectedBeforeRepository(overrides) {
  const copyMock = mock.method(slotRepository, "copyWeek", async () => okCopyResult);
  await assert.rejects(
    () => copyWeek(copyWeekInput(overrides), 3),
    (err) => err.code === "TARGET_WEEK_NOT_VALID" && err.statusCode === 422,
  );
  assert.equal(copyMock.mock.callCount(), 0);
}

void describe("copyWeek service unit (MH-09)", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  void describe("day offset", () => {
    const offsetCases = [
      { targetWeekStart: "2026-11-09", expected: 7 },
      { targetWeekStart: "2026-11-30", expected: 28 },
      //Target before the source week: allowed, the offset is negative
      { targetWeekStart: "2026-10-26", expected: -7 },
    ];

    for (const { targetWeekStart, expected } of offsetCases) {
      void it(`passes dayOffset ${expected} for target week ${targetWeekStart}`, async () => {
        const copyMock = mock.method(slotRepository, "copyWeek", async () => okCopyResult);

        await copyWeek(copyWeekInput({ targetWeekStart }), 3);

        assert.equal(copyMock.mock.calls[0].arguments[0].dayOffset, expected);
      });
    }

    void it("computes an exact number of days across a daylight saving change", async () => {
      //Summer time in Italy ends on Sunday 25 October 2026
      const copyMock = mock.method(slotRepository, "copyWeek", async () => okCopyResult);

      await copyWeek(copyWeekInput({ sourceWeekStart: "2026-10-19", targetWeekStart: "2026-10-26" }), 3);

      assert.equal(copyMock.mock.calls[0].arguments[0].dayOffset, 7);
    });

    void it("passes every input field and the creator to the repository", async () => {
      const copyMock = mock.method(slotRepository, "copyWeek", async () => okCopyResult);

      await copyWeek(copyWeekInput({ weeks: 4, copyMenus: true }), 3);

      assert.deepEqual(copyMock.mock.calls[0].arguments[0], {
        sourceWeekStart: "2026-11-02",
        targetWeekStart: "2026-11-09",
        weeks: 4,
        copyMenus: true,
        dayOffset: 7,
        createdBy: 3,
      });
    });
  });

  void describe("target weeks that include the source week", () => {
    void it("rejects a target week equal to the source week", async () => {
      await assertRejectedBeforeRepository({ targetWeekStart: "2026-11-02" });
    });

    void it("rejects target weeks starting from the source week", async () => {
      await assertRejectedBeforeRepository({ targetWeekStart: "2026-11-02", weeks: 3 });
    });

    void it("rejects target weeks that start the week before the source week and reach it", async () => {
      //Target from 26 Oct for 2 weeks: 26 Oct and 2 Nov, so it includes the source week
      await assertRejectedBeforeRepository({ targetWeekStart: "2026-10-26", weeks: 2 });
    });

    void it("rejects target weeks whose last week is the source week", async () => {
      //Target from 5 Oct for 5 weeks: the last one is 2 Nov
      await assertRejectedBeforeRepository({ targetWeekStart: "2026-10-05", weeks: 5 });
    });

    void it("accepts one target week just before the source week (dayOffset = -7 * weeks)", async () => {
      //Limit of the rule dayOffset > -7 * weeks: -7 > -7 is false, so the copy is allowed
      const copyMock = mock.method(slotRepository, "copyWeek", async () => okCopyResult);

      await copyWeek(copyWeekInput({ targetWeekStart: "2026-10-26", weeks: 1 }), 3);

      assert.equal(copyMock.mock.callCount(), 1);
      assert.equal(copyMock.mock.calls[0].arguments[0].dayOffset, -7);
    });

    void it("accepts target weeks that end just before the source week", async () => {
      //Target from 5 Oct for 4 weeks: 5, 12, 19 and 26 Oct, the source week is the next one
      const copyMock = mock.method(slotRepository, "copyWeek", async () => okCopyResult);

      await copyWeek(copyWeekInput({ targetWeekStart: "2026-10-05", weeks: 4 }), 3);

      assert.equal(copyMock.mock.callCount(), 1);
      assert.equal(copyMock.mock.calls[0].arguments[0].dayOffset, -28);
    });
  });

  void describe("repository results", () => {
    const errorCases = [
      { flag: "targetWeekNotValid", code: "TARGET_WEEK_NOT_VALID", statusCode: 422 },
      { flag: "sourceEmpty", code: "NO_SLOTS_IN_SOURCE_WEEK", statusCode: 404 },
      { flag: "targetHasReservations", code: "TARGET_WEEK_HAS_RESERVATIONS", statusCode: 409 },
      { flag: "overlap", code: "SLOT_OVERLAP", statusCode: 409 },
    ];

    for (const { flag, code, statusCode } of errorCases) {
      void it(`maps ${flag} to ${statusCode} ${code}`, async () => {
        mock.method(slotRepository, "copyWeek", async () => ({ [flag]: true }));

        await assert.rejects(
          () => copyWeek(copyWeekInput(), 3),
          (err) => err.code === code && err.statusCode === statusCode,
        );
      });
    }

    void it("returns only the created slots and the number of replaced slots", async () => {
      const createdSlots = [
        { id: 41, startAt: "2026-11-09T11:00:00.000Z", endAt: "2026-11-09T12:00:00.000Z", totalSeats: 40 },
        { id: 42, startAt: "2026-11-09T17:30:00.000Z", endAt: "2026-11-09T19:00:00.000Z", totalSeats: 36 },
      ];
      mock.method(slotRepository, "copyWeek", async () => ({ createdSlots, replacedSlots: 2, extra: "ignored" }));

      const result = await copyWeek(copyWeekInput(), 3);

      assert.deepEqual(result, { createdSlots, replacedSlots: 2 });
    });

    void it("propagates unexpected repository errors", async () => {
      mock.method(slotRepository, "copyWeek", async () => {
        throw new Error("Database error");
      });

      await assert.rejects(() => copyWeek(copyWeekInput(), 3), (err) => err.message === "Database error");
      });
  });
});

  void describe("updateSlotMenu", () => {
    void it("trims surrounding whitespace and keeps the indentation inside the menu", async ({ mock }) => {
      const menu = "- Soup\n  - with bread";
      const update = mock.method(slotRepository, "updateSlotMenu", async (slotId, text) => ({ slotId, menu: text }));

      assert.deepEqual(await updateSlotMenu(7, ` \n${menu}\n `), { slotId: 7, menu });
      assert.deepEqual(update.mock.calls[0].arguments, [7, menu]);
    });

    void it("removes a menu for null or a whitespace-only string", async ({ mock }) => {
      const update = mock.method(slotRepository, "updateSlotMenu", async (slotId, menu) => ({ slotId, menu }));

      assert.deepEqual(await updateSlotMenu(7, null), { slotId: 7, menu: null });
      assert.deepEqual(await updateSlotMenu(7, " \n\t "), { slotId: 7, menu: null });
      assert.deepEqual(update.mock.calls.map((call) => call.arguments), [[7, null], [7, null]]);
    });

    void it("allows 5,000 Unicode code points after trimming and rejects longer menus", async ({ mock }) => {
      const menu = "🍲".repeat(5000);
      const update = mock.method(slotRepository, "updateSlotMenu", async (slotId, text) => ({ slotId, menu: text }));

      assert.deepEqual(await updateSlotMenu(7, ` ${menu} `), { slotId: 7, menu });
      await assert.rejects(updateSlotMenu(7, `${menu}a`), { statusCode: 400, code: "INVALID_INPUT" });
      assert.equal(update.mock.callCount(), 1);
    });

    void it("rejects missing values, non-strings, NUL and lone surrogates before writing", async ({ mock }) => {
      const update = mock.method(slotRepository, "updateSlotMenu");

      const invalidMenus = [undefined, 12, {}, "Soup\u0000", "Soup\uD800", "Soup\uDC00"];
      await Promise.all(invalidMenus.map((menu) =>
        assert.rejects(updateSlotMenu(7, menu), { statusCode: 400, code: "INVALID_INPUT" }),
      ));
      assert.equal(update.mock.callCount(), 0);
    });

    void it("reports a missing slot and a slot that has already started", async ({ mock }) => {
      mock.method(slotRepository, "updateSlotMenu", async (slotId) => slotId === 7 ? null : { started: true });

      await assert.rejects(updateSlotMenu(7, "Soup"), { statusCode: 404, code: "SLOT_NOT_FOUND" });
      await assert.rejects(updateSlotMenu(8, "Soup"), { statusCode: 422, code: "SLOT_STARTED" });
    });
  });
});
