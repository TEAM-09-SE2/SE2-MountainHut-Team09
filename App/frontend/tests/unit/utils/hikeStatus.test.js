import { hikeStatus, isHikeOverdue } from "../../../src/utils/hikeFormat";

const DEPARTURE = "2030-07-10T05:00:00.000Z";
const RETURN = "2030-07-10T15:00:00.000Z";

const hike = (overrides) => ({
  departureAt: DEPARTURE,
  expectedReturnAt: RETURN,
  ...overrides,
});

describe("hikeStatus (MH-22)", () => {
  it.each([
    { status: "planned", now: "2030-07-10T12:00:00.000Z" },
    { status: "in_progress", now: "2030-07-09T12:00:00.000Z" },
    { status: "completed", now: "2030-07-09T12:00:00.000Z" },
    { status: "cancelled", now: "2030-07-11T12:00:00.000Z" },
  ])("trusts the server status $status over the browser clock", ({ status, now }) => {
    expect(hikeStatus(hike({ status, completedAt: null }), new Date(now))).toBe(status);
  });

  it("ignores a status it does not know and works it out from the times", () => {
    expect(hikeStatus(hike({ status: "archived" }), new Date("2030-07-09T12:00:00.000Z"))).toBe(
      "planned",
    );
    expect(
      hikeStatus(
        hike({ status: "archived", completedAt: "2030-07-10T14:00:00.000Z" }),
        new Date("2030-07-09T12:00:00.000Z"),
      ),
    ).toBe("completed");
  });

  it("counts a hike closed exactly at the departure as completed, not cancelled", () => {
    expect(hikeStatus(hike({ completedAt: DEPARTURE }))).toBe("completed");
    expect(hikeStatus(hike({ completedAt: "2030-07-10T04:59:59.000Z" }))).toBe("cancelled");
  });

  it("counts a hike as started from the very moment of its departure", () => {
    expect(hikeStatus(hike(), new Date("2030-07-10T04:59:59.000Z"))).toBe("planned");
    expect(hikeStatus(hike(), new Date(DEPARTURE))).toBe("in_progress");
  });
});

describe("isHikeOverdue (MH-22)", () => {
  it("is true only for a hike in progress that the server marks as overdue", () => {
    expect(isHikeOverdue(hike({ status: "in_progress", overdue: true }))).toBe(true);
    expect(isHikeOverdue(hike({ status: "in_progress", overdue: false }))).toBe(false);
    expect(isHikeOverdue(hike({ status: "in_progress" }))).toBe(false);
  });

  it.each(["planned", "completed", "cancelled"])(
    "is false for a %s hike even with the overdue flag set",
    (status) => {
      expect(isHikeOverdue(hike({ status, overdue: true }))).toBe(false);
    },
  );
});
