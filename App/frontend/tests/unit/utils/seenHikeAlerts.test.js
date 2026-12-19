import {
  forgetOldAlerts,
  markAlertSeen,
  readSeenAlertIds,
  seenAlertsKey,
} from "../../../src/utils/seenHikeAlerts";

//The module keeps a memory copy for each user, so every test uses users of its own
const storedIds = (userId) => JSON.parse(localStorage.getItem(seenAlertsKey(userId)));

describe("seenHikeAlerts (MH-24)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps one list per staff member", () => {
    expect(seenAlertsKey(7)).toBe("mountainhut.hikeAlerts.seen.7");
  });

  it("starts with no alerts seen", () => {
    expect(readSeenAlertIds(101)).toEqual(new Set());
  });

  it("saves an alert as seen, once", () => {
    markAlertSeen(102, 5);
    markAlertSeen(102, 9);
    markAlertSeen(102, 5);

    expect(readSeenAlertIds(102)).toEqual(new Set([5, 9]));
    expect(storedIds(102)).toEqual([5, 9]);
  });

  it("does not mix the alerts of two staff members", () => {
    markAlertSeen(103, 5);

    expect(readSeenAlertIds(104)).toEqual(new Set());
  });

  it("ignores stored values that are not alert ids", () => {
    localStorage.setItem(seenAlertsKey(105), JSON.stringify([3, "4", null, 2.5, 8]));
    expect(readSeenAlertIds(105)).toEqual(new Set([3, 8]));

    localStorage.setItem(seenAlertsKey(105), JSON.stringify({ ids: [3] }));
    expect(readSeenAlertIds(105)).toEqual(new Set());
  });

  it("does not fail on a corrupted list", () => {
    localStorage.setItem(seenAlertsKey(106), "not json");

    expect(readSeenAlertIds(106)).toEqual(new Set());
  });

  it("keeps the alerts in memory when the browser blocks localStorage", () => {
    const blocked = () => {
      throw new DOMException("Blocked", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);

    expect(() => markAlertSeen(107, 4)).not.toThrow();
    expect(readSeenAlertIds(107)).toEqual(new Set([4]));
  });

  it("forgets the alerts that are no longer in the answer", () => {
    for (const id of [1, 2, 3, 4]) markAlertSeen(108, id);

    forgetOldAlerts(108, [2, 4]);

    expect(readSeenAlertIds(108)).toEqual(new Set([2, 4]));
  });

  it("keeps an alert newer than the answer: another tab may have just shown it", () => {
    for (const id of [1, 5, 9]) markAlertSeen(109, id);

    forgetOldAlerts(109, [5]);

    expect(readSeenAlertIds(109)).toEqual(new Set([5, 9]));
  });

  it("forgets nothing when the answer is empty", () => {
    for (const id of [1, 2]) markAlertSeen(110, id);

    forgetOldAlerts(110, []);

    expect(readSeenAlertIds(110)).toEqual(new Set([1, 2]));
  });

  it("does not write when nothing is forgotten", () => {
    markAlertSeen(111, 3);
    const setItem = vi.spyOn(Storage.prototype, "setItem");

    forgetOldAlerts(111, [3, 6]);

    expect(setItem).not.toHaveBeenCalled();
  });
});
