import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";

import occupancyRepository from "../../../src/database/occupancy.repository.js";
import occupancyService from "../../../src/services/occupancy.service.js";

afterEach(() => {
  mock.reset();
});

const SLOT_START = new Date("2099-12-15T11:00:00.000Z");
const SLOT_END = new Date("2099-12-15T13:00:00.000Z");

const row = (overrides = {}) => ({
  id: 7,
  start_at: SLOT_START,
  end_at: SLOT_END,
  reservation_count: 2,
  table_number: 1,
  seats: 4,
  free_seats: 1,
  ...overrides,
});

function mockRows(rows) {
  return mock.method(occupancyRepository, "findOccupancyRows", async () => rows);
}

void describe("occupancyService.getOccupancy", () => {
  // Verifies the period is passed to the repository unchanged.
  void it("reads the rows of the period from the repository", async () => {
    const repositoryMock = mockRows([]);

    await occupancyService.getOccupancy("2099-12-01", "2099-12-07");

    assert.deepEqual(repositoryMock.mock.calls[0].arguments, ["2099-12-01", "2099-12-07"]);
  });

  // Verifies a period without slots gives an empty list.
  void it("returns an empty list when the period has no slots", async () => {
    mockRows([]);

    assert.deepEqual(await occupancyService.getOccupancy("2099-12-01", "2099-12-07"), []);
  });

  // Verifies the rows of one slot are grouped into a single slot with its tables and totals.
  void it("groups the tables of a slot and adds up its seats", async () => {
    mockRows([
      row({ table_number: 1, seats: 4, free_seats: 1 }),
      row({ table_number: 2, seats: 6, free_seats: 6 }),
    ]);

    const result = await occupancyService.getOccupancy("2099-12-15", "2099-12-15");

    assert.deepEqual(result, [
      {
        id: 7,
        startAt: "2099-12-15T11:00:00.000Z",
        endAt: "2099-12-15T13:00:00.000Z",
        totalSeats: 10,
        bookedSeats: 3,
        freeSeats: 7,
        reservationCount: 2,
        tables: [
          { tableNumber: 1, seats: 4, bookedSeats: 3, freeSeats: 1 },
          { tableNumber: 2, seats: 6, bookedSeats: 0, freeSeats: 6 },
        ],
      },
    ]);
  });

  // Verifies a new slot starts when the slot id changes, keeping the order of the rows.
  void it("returns one entry per slot in the order of the rows", async () => {
    mockRows([
      row({ id: 7 }),
      row({
        id: 8,
        start_at: new Date("2099-12-15T13:00:00.000Z"),
        end_at: new Date("2099-12-15T15:00:00.000Z"),
        reservation_count: 0,
        free_seats: 4,
      }),
    ]);

    const result = await occupancyService.getOccupancy("2099-12-15", "2099-12-15");

    assert.deepEqual(
      result.map((slot) => [slot.id, slot.reservationCount, slot.freeSeats]),
      [
        [7, 2, 1],
        [8, 0, 4],
      ],
    );
  });

  // Verifies a slot without tables (NULL table columns) is returned with no tables and zero seats.
  void it("returns a slot without tables with zero seats", async () => {
    mockRows([row({ reservation_count: 0, table_number: null, seats: null, free_seats: null })]);

    const [slot] = await occupancyService.getOccupancy("2099-12-15", "2099-12-15");

    assert.deepEqual(slot.tables, []);
    assert.equal(slot.totalSeats, 0);
    assert.equal(slot.bookedSeats, 0);
    assert.equal(slot.freeSeats, 0);
  });
});
