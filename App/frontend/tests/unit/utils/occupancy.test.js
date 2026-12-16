import {
  STATUS,
  bookingsLink,
  buildWeekGrid,
  groupByDay,
  isValidDay,
  parseView,
  periodOf,
  shiftDate,
  slotStatus,
} from "../../../src/utils/occupancy";

describe("occupancy periods", () => {
  it("uses a single day or the Monday-to-Sunday week across months", () => {
    expect(periodOf("day", "2026-04-01")).toEqual({ from: "2026-04-01", to: "2026-04-01" });
    expect(periodOf("week", "2026-04-01")).toEqual({ from: "2026-03-30", to: "2026-04-05" });
    expect(shiftDate("day", "2026-04-01", -1)).toBe("2026-03-31");
    expect(shiftDate("week", "2026-04-01", 1)).toBe("2026-04-08");
  });

  it("rejects impossible dates and defaults an unknown view to the week", () => {
    expect(isValidDay("2026-02-29")).toBe(false);
    expect(isValidDay("2028-02-29")).toBe(true);
    expect(isValidDay(null)).toBe(false);
    expect(parseView("month")).toBe("week");
    expect(parseView("day")).toBe("day");
  });
});

describe("slotStatus", () => {
  const endAt = "2026-12-03T12:00:00Z";
  const end = Date.parse(endAt);

  it.each([
    [7, 3, end - 1, STATUS.AVAILABLE],
    [8, 2, end - 1, STATUS.ALMOST_FULL],
    [10, 0, end - 1, STATUS.FULL],
    [11, -1, end - 1, STATUS.FULL],
    [10, 0, end, STATUS.CONCLUDED],
  ])("labels %i booked and %i free at %i as %s", (bookedSeats, freeSeats, now, status) => {
    expect(slotStatus({ endAt, totalSeats: 10, bookedSeats, freeSeats }, now)).toBe(status);
  });
});

describe("occupancy week layout", () => {
  it("groups matching local start times and keeps multiple slots in one cell across DST", () => {
    const saturday = { id: 1, startAt: "2026-03-28T11:00:00Z", endAt: "2026-03-28T12:00:00Z" };
    const sunday = { id: 2, startAt: "2026-03-29T10:00:00Z", endAt: "2026-03-29T11:00:00Z" };
    const longer = { ...sunday, id: 3, endAt: "2026-03-29T11:30:00Z" };
    const nextWeek = { ...sunday, id: 4, startAt: "2026-03-29T22:30:00Z" };
    const slots = [saturday, sunday, longer, nextWeek];
    const { days, rows } = buildWeekGrid(slots, "2026-03-23");

    expect(days).toHaveLength(7);
    expect(rows).toEqual([{
      time: "12:00",
      endTimes: ["13:00", "13:30"],
      cells: { "2026-03-28": [saturday], "2026-03-29": [sunday, longer] },
    }]);
    expect(groupByDay(slots, days).slice(-3)).toEqual([
      { day: "2026-03-27", slots: [] },
      { day: "2026-03-28", slots: [saturday] },
      { day: "2026-03-29", slots: [sunday, longer] },
    ]);
  });

  it("links to bookings scoped to the day and slot", () => {
    expect(bookingsLink("2026-03-29", 2)).toBe("/staff/bookings?date=2026-03-29&slot=2");
  });
});
