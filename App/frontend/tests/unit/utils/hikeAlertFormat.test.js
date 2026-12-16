import {
  ACTIVE_HIKES_PATH,
  LAST_ALERT_HOURS,
  byUrgency,
  formatAlertTime,
  formatShortDate,
  hikerName,
  isLastAlert,
  lateHeading,
} from "../../../src/utils/hikeAlertFormat";

describe("hikeAlertFormat (MH-24)", () => {
  it("links to the active hikes page of MH-21", () => {
    expect(ACTIVE_HIKES_PATH).toBe("/staff/hikes");
  });

  it("treats the 6-hour alert as the last one", () => {
    expect(LAST_ALERT_HOURS).toBe(6);
    expect(isLastAlert({ hoursLate: 2 })).toBe(false);
    expect(isLastAlert({ hoursLate: 5 })).toBe(false);
    expect(isLastAlert({ hoursLate: 6 })).toBe(true);
  });

  it("says how many hours late, and 'at least 6' for the last alert", () => {
    expect(lateHeading(2)).toBe("2 hours late");
    expect(lateHeading(5)).toBe("5 hours late");
    expect(lateHeading(6)).toBe("At least 6 hours late");
    //Never sent by the API, but the heading stays capped
    expect(lateHeading(9)).toBe("At least 6 hours late");
  });

  it("formats a short date in hut time", () => {
    expect(formatShortDate("2026-12-15T14:40:00.000Z")).toBe("Tue 15 Dec");
    //23:30 UTC is already the next day at the hut (Europe/Rome)
    expect(formatShortDate("2026-12-15T23:30:00.000Z")).toBe("Wed 16 Dec");
  });

  it("shows only the time for an alert of today at the hut", () => {
    const now = new Date("2026-12-15T18:00:00.000Z");
    expect(formatAlertTime("2026-12-15T14:40:00.000Z", now)).toBe("15:40");
  });

  it("adds the date for an alert of an earlier day at the hut", () => {
    const now = new Date("2026-12-16T08:00:00.000Z");
    expect(formatAlertTime("2026-12-15T14:40:00.000Z", now)).toBe("Tue 15 Dec, 15:40");
  });

  it("compares the days in hut time, not in UTC", () => {
    //Both are 16 December at the hut, although the first one is still 15 December in UTC
    const now = new Date("2026-12-16T10:00:00.000Z");
    expect(formatAlertTime("2026-12-15T23:30:00.000Z", now)).toBe("00:30");
  });

  it("builds the hiker's full name", () => {
    expect(hikerName({ hiker: { firstName: "Ada", lastName: "Rossi" } })).toBe("Ada Rossi");
  });

  it("sorts the missing alerts before the return alerts, keeping their order", () => {
    const alerts = [
      { id: 1, kind: "returned" },
      { id: 2, kind: "missing" },
      { id: 3, kind: "returned" },
      { id: 4, kind: "missing" },
    ];
    expect([...alerts].sort(byUrgency).map((alert) => alert.id)).toEqual([2, 4, 1, 3]);
  });
});
