import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import occupancyController from "../../../src/controllers/occupancy.controller.js";
import occupancyService from "../../../src/services/occupancy.service.js";
import { BadRequestError } from "../../../src/errors/ErrorClass.js";

afterEach(() => {
  mock.reset();
});

function createResponse() {
  return {
    status: mock.fn(function (statusCode) {
      this.statusCode = statusCode;
      return this;
    }),
    json: mock.fn(function (body) {
      this.body = body;
      return this;
    }),
  };
}

const occupancy = [
  {
    id: 7,
    startAt: "2099-12-15T11:00:00.000Z",
    endAt: "2099-12-15T13:00:00.000Z",
    totalSeats: 4,
    bookedSeats: 2,
    freeSeats: 2,
    reservationCount: 1,
    tables: [{ tableNumber: 1, seats: 4, bookedSeats: 2, freeSeats: 2 }],
  },
];

function mockService() {
  return mock.method(occupancyService, "getOccupancy", async () => occupancy);
}

// Calls the controller with the given query and checks it fails with 400 INVALID_INPUT
// without reaching the service.
async function assertInvalidPeriod(query, message) {
  const serviceMock = mockService();

  await assert.rejects(
    occupancyController.getOccupancy({ query }, createResponse()),
    (error) => {
      assert.ok(error instanceof BadRequestError);
      assert.equal(error.statusCode, 400);
      assert.equal(error.code, "INVALID_INPUT");
      if (message) {
        assert.equal(error.message, message);
      }
      return true;
    },
  );
  assert.equal(serviceMock.mock.callCount(), 0);
}

void describe("occupancyController.getOccupancy", () => {
  // Verifies the validated period reaches the service unchanged.
  void it("passes from and to to the service", async () => {
    const serviceMock = mockService();

    await occupancyController.getOccupancy(
      { query: { from: "2099-12-01", to: "2099-12-07" } },
      createResponse(),
    );

    assert.deepEqual(serviceMock.mock.calls[0].arguments, ["2099-12-01", "2099-12-07"]);
  });

  // Verifies the occupancy returned by the service is sent back as it is with status 200.
  void it("answers 200 with the occupancy of the period", async () => {
    mockService();
    const response = createResponse();

    await occupancyController.getOccupancy(
      { query: { from: "2099-12-01", to: "2099-12-07" } },
      response,
    );

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, occupancy);
  });

  // Verifies a single-day period (from equal to to) is accepted.
  void it("accepts a period of a single day", async () => {
    const serviceMock = mockService();

    await occupancyController.getOccupancy(
      { query: { from: "2099-12-15", to: "2099-12-15" } },
      createResponse(),
    );

    assert.equal(serviceMock.mock.callCount(), 1);
  });

  // Verifies the longest allowed period, 31 days, is accepted.
  void it("accepts a period of exactly 31 days", async () => {
    const serviceMock = mockService();

    await occupancyController.getOccupancy(
      { query: { from: "2099-12-01", to: "2099-12-31" } },
      createResponse(),
    );

    assert.equal(serviceMock.mock.callCount(), 1);
  });

  // Verifies a request without from and to is rejected.
  void it("rejects a missing period with 400", async () => {
    await assertInvalidPeriod({}, "from and to are required, format YYYY-MM-DD.");
  });

  // Verifies a date that is not in the YYYY-MM-DD format is rejected.
  void it("rejects a date not in the YYYY-MM-DD format with 400", async () => {
    await assertInvalidPeriod({ from: "15/12/2099", to: "2099-12-20" });
  });

  // Verifies year 0000, valid in JavaScript but not in PostgreSQL, is rejected.
  void it("rejects year 0000 with 400", async () => {
    await assertInvalidPeriod({ from: "0000-01-01", to: "2099-12-20" });
  });

  // Verifies a date that JavaScript cannot parse (month 13) is rejected.
  void it("rejects a date that cannot be parsed with 400", async () => {
    await assertInvalidPeriod({ from: "2099-12-01", to: "2099-13-01" });
  });

  // Verifies a day that does not exist in the calendar is rejected, even if JavaScript rolls it over.
  void it("rejects a day that does not exist in the calendar with 400", async () => {
    await assertInvalidPeriod({ from: "2099-02-30", to: "2099-03-05" });
  });

  // Verifies a period whose end comes before its start is rejected.
  void it("rejects to before from with 400", async () => {
    await assertInvalidPeriod(
      { from: "2099-12-10", to: "2099-12-09" },
      "to must not be before from.",
    );
  });

  // Verifies a period longer than 31 days is rejected.
  void it("rejects a period longer than 31 days with 400", async () => {
    await assertInvalidPeriod(
      { from: "2099-12-01", to: "2100-01-01" },
      "The period must be at most 31 days.",
    );
  });

  // Verifies an error of the service is passed on to the error handler.
  void it("passes on the errors of the service", async () => {
    const failure = new Error("database down");
    mock.method(occupancyService, "getOccupancy", async () => {
      throw failure;
    });

    await assert.rejects(
      occupancyController.getOccupancy(
        { query: { from: "2099-12-01", to: "2099-12-07" } },
        createResponse(),
      ),
      failure,
    );
  });
});
