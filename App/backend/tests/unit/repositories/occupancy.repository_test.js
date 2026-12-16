import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import pool from "../../../src/database/connection.js";
import occupancyRepository from "../../../src/database/occupancy.repository.js";

afterEach(() => {
  mock.reset();
});

const rows = [
  {
    id: 7,
    start_at: new Date("2099-12-15T11:00:00.000Z"),
    end_at: new Date("2099-12-15T13:00:00.000Z"),
    reservation_count: 2,
    table_number: 1,
    seats: 4,
    free_seats: 1,
  },
];

void describe("findOccupancyRows_unit", () => {
  // Verifies from and to are passed as the parameters of the query.
  void it("passes from and to as parameters", async () => {
    const queryMock = mock.method(pool, "query", async () => ({ rows: [] }));

    await occupancyRepository.findOccupancyRows("2099-12-01", "2099-12-07");

    assert.deepEqual(queryMock.mock.calls[0].arguments[1], ["2099-12-01", "2099-12-07"]);
  });

  // Verifies the slots are selected by their start day in the hut's local time.
  void it("filters the slots by their start day in hut local time", async () => {
    const queryMock = mock.method(pool, "query", async () => ({ rows: [] }));

    await occupancyRepository.findOccupancyRows("2099-12-01", "2099-12-07");

    assert.match(
      queryMock.mock.calls[0].arguments[0],
      /AT TIME ZONE 'Europe\/Rome'\)::date BETWEEN \$1::date AND \$2::date/,
    );
  });

  // Verifies only confirmed bookings are counted.
  void it("counts only confirmed reservations", async () => {
    const queryMock = mock.method(pool, "query", async () => ({ rows: [] }));

    await occupancyRepository.findOccupancyRows("2099-12-01", "2099-12-07");

    assert.match(queryMock.mock.calls[0].arguments[0], /status = 'confirmed'/);
  });

  // Verifies the rows of the query are returned as they are.
  void it("returns the rows of the query", async () => {
    mock.method(pool, "query", async () => ({ rows }));

    assert.deepEqual(
      await occupancyRepository.findOccupancyRows("2099-12-01", "2099-12-07"),
      rows,
    );
  });
});
