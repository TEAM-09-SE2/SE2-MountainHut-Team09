import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import slotRepository from "../../../src/database/slot.repository.js";
import { createSlotController, getSlotByIdController, copyWeekController } from "../../../src/controllers/slot.controllers.js";

void describe("slotController unit", () => {
  void describe("createSlotController validation", () => {
    void it("forwards error to next when body is missing or not an object", async () => {
      const req = { body: null };
      let passedError = null;

      await createSlotController(req, {}, (err) => {
        passedError = err;
      });

      assert.ok(passedError);
      assert.equal(passedError.code, "INVALID_INPUT");
    });

    void it("forwards error to next when startAt or endAt has an invalid calendar date", async () => {
      const req = {
        body: {
          startAt: "2026-11-31T12:00:00+01:00", // November 31st does not exist
          endAt: "2026-11-31T13:00:00+01:00",
          tables: [{ tableNumber: 1, seats: 4 }],
        },
      };
      let passedError = null;

      await createSlotController(req, {}, (err) => {
        passedError = err;
      });

      assert.ok(passedError);
      assert.equal(passedError.code, "INVALID_INPUT");
    });

    void it("forwards error to next when endAt is before or equal to startAt", async () => {
      const req = {
        body: {
          startAt: "2026-11-01T13:00:00+01:00",
          endAt: "2026-11-01T12:00:00+01:00",
          tables: [{ tableNumber: 1, seats: 4 }],
        },
      };
      let passedError = null;

      await createSlotController(req, {}, (err) => {
        passedError = err;
      });

      assert.ok(passedError);
      assert.equal(passedError.code, "INVALID_INPUT");
    });

    void it("forwards error to next when neither tables nor copyTablesFromSlotId is sent", async () => {
      const req = {
        body: {
          startAt: "2026-11-01T12:00:00+01:00",
          endAt: "2026-11-01T13:00:00+01:00",
        },
      };
      let passedError = null;

      await createSlotController(req, {}, (err) => {
        passedError = err;
      });

      assert.ok(passedError);
      assert.equal(passedError.code, "INVALID_INPUT");
    });

    void it("forwards error to next when both tables and copyTablesFromSlotId are sent", async () => {
      const req = {
        body: {
          startAt: "2026-11-01T12:00:00+01:00",
          endAt: "2026-11-01T13:00:00+01:00",
          tables: [{ tableNumber: 1, seats: 4 }],
          copyTablesFromSlotId: 10,
        },
      };
      let passedError = null;

      await createSlotController(req, {}, (err) => {
        passedError = err;
      });

      assert.ok(passedError);
      assert.equal(passedError.code, "INVALID_INPUT");
    });

    void it("forwards error to next when tables field is an empty array or not an array", async () => {
      const req = {
        body: {
          startAt: "2026-11-01T12:00:00+01:00",
          endAt: "2026-11-01T13:00:00+01:00",
          tables: [],
        },
      };
      let passedError = null;

      await createSlotController(req, {}, (err) => {
        passedError = err;
      });

      assert.ok(passedError);
      assert.equal(passedError.code, "INVALID_INPUT");
    });

    void it("forwards error to next when table numbers or seats are decimal, non-positive, or overflow", async () => {
      // Case 1: Decimal seats
      const reqDecimal = {
        body: {
          startAt: "2026-11-01T12:00:00+01:00",
          endAt: "2026-11-01T13:00:00+01:00",
          tables: [{ tableNumber: 1, seats: 2.5 }],
        },
      };
      let passedError = null;
      await createSlotController(reqDecimal, {}, (err) => {
        passedError = err;
      });
      assert.ok(passedError);
      assert.equal(passedError.code, "INVALID_INPUT");

      // Case 2: Max integer overflow (> 2147483647)
      const reqOverflow = {
        body: {
          startAt: "2026-11-01T12:00:00+01:00",
          endAt: "2026-11-01T13:00:00+01:00",
          tables: [{ tableNumber: 1, seats: 3000000000 }],
        },
      };
      passedError = null;
      await createSlotController(reqOverflow, {}, (err) => {
        passedError = err;
      });
      assert.ok(passedError);
      assert.equal(passedError.code, "INVALID_INPUT");
    });

    void it("forwards error to next when table numbers are duplicate", async () => {
      const req = {
        body: {
          startAt: "2026-11-01T12:00:00+01:00",
          endAt: "2026-11-01T13:00:00+01:00",
          tables: [
            { tableNumber: 1, seats: 4 },
            { tableNumber: 1, seats: 2 },
          ],
        },
      };
      let passedError = null;

      await createSlotController(req, {}, (err) => {
        passedError = err;
      });

      assert.ok(passedError);
      assert.equal(passedError.code, "INVALID_INPUT");
    });

    void it("forwards error to next when copyTablesFromSlotId is not a positive integer", async () => {
      const req = {
        body: {
          startAt: "2026-11-01T12:00:00+01:00",
          endAt: "2026-11-01T13:00:00+01:00",
          copyTablesFromSlotId: -1,
        },
      };
      let passedError = null;

      await createSlotController(req, {}, (err) => {
        passedError = err;
      });

      assert.ok(passedError);
      assert.equal(passedError.code, "INVALID_INPUT");
    });
  });

  void describe("getSlotByIdController validation", () => {
    void it("forwards error to next when slot id parameter is missing or not a positive integer", async () => {
      const req = { params: { id: "abc" } };
      let passedError = null;

      await getSlotByIdController(req, {}, (err) => {
        passedError = err;
      });

      assert.ok(passedError);
      assert.equal(passedError.code, "INVALID_INPUT");
    });
  });
});

//MH-09 helpers, at module level so the copyWeekController tests share them
const validCopyWeekBody = { sourceWeekStart: "2026-11-02", targetWeekStart: "2026-11-09" };

//Calls the controller and returns what it sent: the status and body, or the error passed to next
async function callCopyWeekController(body, userId = 7) {
  const sent = { status: null, body: null, error: null };
  const response = {
    status(code) {
      sent.status = code;
      return this;
    },
    json(payload) {
      sent.body = payload;
      return this;
    },
  };
  await copyWeekController({ body, user: { id: userId } }, response, (error) => {
    sent.error = error;
  });
  return sent;
}

//The controller must answer 400 INVALID_INPUT without calling the repository
async function assertInvalidCopyWeekInput(body) {
  const copyMock = mock.method(slotRepository, "copyWeek", async () => ({ createdSlots: [], replacedSlots: 0 }));
  const sent = await callCopyWeekController(body);
  assert.ok(sent.error, `expected INVALID_INPUT for ${JSON.stringify(body)}`);
  assert.equal(sent.error.code, "INVALID_INPUT");
  assert.equal(sent.error.statusCode, 400);
  assert.equal(sent.status, null);
  assert.equal(copyMock.mock.callCount(), 0);
}

//One test per invalid body, so each case is reported on its own
const invalidCopyWeekBodies = [
  { name: "a missing body", body: undefined },
  { name: "a null body", body: null },
  { name: "a string body", body: "2026-11-02" },
  { name: "a number body", body: 42 },
  { name: "an array body", body: [] },
  { name: "a missing sourceWeekStart", body: { targetWeekStart: "2026-11-09" } },
  { name: "a missing targetWeekStart", body: { sourceWeekStart: "2026-11-02" } },
  ...["2026-11-2", "02-11-2026", "2026/11/02", "2026-11-02T00:00:00Z", 20261102, ""].flatMap((value) => [
    { name: `sourceWeekStart ${JSON.stringify(value)} (not YYYY-MM-DD)`, body: { ...validCopyWeekBody, sourceWeekStart: value } },
    { name: `targetWeekStart ${JSON.stringify(value)} (not YYYY-MM-DD)`, body: { ...validCopyWeekBody, targetWeekStart: value } },
  ]),
  { name: "a sourceWeekStart that does not exist (30 Feb)", body: { ...validCopyWeekBody, sourceWeekStart: "2026-02-30" } },
  { name: "a targetWeekStart that does not exist (month 13)", body: { ...validCopyWeekBody, targetWeekStart: "2026-13-02" } },
  { name: "a sourceWeekStart that is a Tuesday", body: { ...validCopyWeekBody, sourceWeekStart: "2026-11-03" } },
  { name: "a targetWeekStart that is a Sunday", body: { ...validCopyWeekBody, targetWeekStart: "2026-11-08" } },
  //Leap years: 29 Feb 2028 exists but is a Tuesday, 29 Feb 2027 does not exist
  { name: "a leap day that is not a Monday (29 Feb 2028)", body: { ...validCopyWeekBody, targetWeekStart: "2028-02-29" } },
  { name: "a 29 Feb in a non-leap year (2027)", body: { ...validCopyWeekBody, targetWeekStart: "2027-02-29" } },
  ...[0, -1, 13, 1.5, "2", null, true].map((weeks) => ({
    name: `weeks ${JSON.stringify(weeks)}`,
    body: { ...validCopyWeekBody, weeks },
  })),
  ...["true", 1, 0, null].map((copyMenus) => ({
    name: `copyMenus ${JSON.stringify(copyMenus)}`,
    body: { ...validCopyWeekBody, copyMenus },
  })),
];

void describe("copyWeekController unit (MH-09)", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  void describe("validation", () => {
    for (const { name, body } of invalidCopyWeekBodies) {
      void it(`rejects ${name}`, async () => {
        await assertInvalidCopyWeekInput(body);
      });
    }
  });

  void it("applies the defaults weeks = 1 and copyMenus = false, and uses the logged-in user as creator", async () => {
    const copyMock = mock.method(slotRepository, "copyWeek", async () => ({ createdSlots: [], replacedSlots: 0 }));

    const sent = await callCopyWeekController(validCopyWeekBody, 7);

    assert.equal(sent.error, null);
    assert.equal(copyMock.mock.callCount(), 1);
    assert.deepEqual(copyMock.mock.calls[0].arguments[0], {
      sourceWeekStart: "2026-11-02",
      targetWeekStart: "2026-11-09",
      weeks: 1,
      copyMenus: false,
      dayOffset: 7,
      createdBy: 7,
    });
  });

  for (const weeks of [1, 12]) {
    void it(`accepts weeks = ${weeks} and copyMenus = true`, async () => {
      const copyMock = mock.method(slotRepository, "copyWeek", async () => ({ createdSlots: [], replacedSlots: 0 }));

      const sent = await callCopyWeekController({ ...validCopyWeekBody, weeks, copyMenus: true });

      assert.equal(sent.error, null);
      assert.equal(copyMock.mock.calls[0].arguments[0].weeks, weeks);
      assert.equal(copyMock.mock.calls[0].arguments[0].copyMenus, true);
    });
  }

  void it("passes an explicit copyMenus = false to the repository", async () => {
    const copyMock = mock.method(slotRepository, "copyWeek", async () => ({ createdSlots: [], replacedSlots: 0 }));

    const sent = await callCopyWeekController({ ...validCopyWeekBody, copyMenus: false });

    assert.equal(sent.error, null);
    assert.equal(copyMock.mock.calls[0].arguments[0].copyMenus, false);
  });

  void it("accepts a Monday in a leap February (28 Feb 2028)", async () => {
    const copyMock = mock.method(slotRepository, "copyWeek", async () => ({ createdSlots: [], replacedSlots: 0 }));

    const sent = await callCopyWeekController({ sourceWeekStart: "2028-02-21", targetWeekStart: "2028-02-28" });

    assert.equal(sent.error, null);
    assert.equal(copyMock.mock.calls[0].arguments[0].dayOffset, 7);
  });

  void it("accepts a copy across the new year", async () => {
    const copyMock = mock.method(slotRepository, "copyWeek", async () => ({ createdSlots: [], replacedSlots: 0 }));

    const sent = await callCopyWeekController({ sourceWeekStart: "2026-12-28", targetWeekStart: "2027-01-04" });

    assert.equal(sent.error, null);
    assert.equal(copyMock.mock.calls[0].arguments[0].dayOffset, 7);
  });

  void it("does not pass unknown body fields to the repository", async () => {
    const copyMock = mock.method(slotRepository, "copyWeek", async () => ({ createdSlots: [], replacedSlots: 0 }));

    await callCopyWeekController({ ...validCopyWeekBody, createdBy: 999, dayOffset: 0 }, 7);

    const args = copyMock.mock.calls[0].arguments[0];
    assert.equal(args.createdBy, 7);
    assert.equal(args.dayOffset, 7);
  });

  void it("answers 201 with the created slots and the number of replaced slots", async () => {
    const result = {
      createdSlots: [{ id: 41, startAt: "2026-11-09T11:00:00.000Z", endAt: "2026-11-09T12:00:00.000Z", totalSeats: 40 }],
      replacedSlots: 2,
    };
    mock.method(slotRepository, "copyWeek", async () => result);

    const sent = await callCopyWeekController(validCopyWeekBody);

    assert.equal(sent.error, null);
    assert.equal(sent.status, 201);
    assert.deepEqual(sent.body, result);
  });

  void it("forwards the business errors of the service to next", async () => {
    mock.method(slotRepository, "copyWeek", async () => ({ targetHasReservations: true }));

    const sent = await callCopyWeekController(validCopyWeekBody);

    assert.equal(sent.status, null);
    assert.equal(sent.error.code, "TARGET_WEEK_HAS_RESERVATIONS");
    assert.equal(sent.error.statusCode, 409);
  });

  void it("forwards unexpected repository errors to next", async () => {
    mock.method(slotRepository, "copyWeek", async () => {
      throw new Error("Database error");
    });

    const sent = await callCopyWeekController(validCopyWeekBody);

    assert.equal(sent.status, null);
    assert.equal(sent.error.message, "Database error");
  });
});
