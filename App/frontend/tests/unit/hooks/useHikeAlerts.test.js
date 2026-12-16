import { act, renderHook } from "@testing-library/react";
import useHikeAlerts, { ALERT_CHECK_INTERVAL } from "../../../src/hooks/useHikeAlerts";
import { useAuth } from "../../../src/context/AuthContext";
import { fetchCurrentUser } from "../../../src/services/authApi";
import { fetchHikeAlerts } from "../../../src/services/hikeAlertApi";
import { markAlertSeen, readSeenAlertIds, seenAlertsKey } from "../../../src/utils/seenHikeAlerts";

vi.mock("../../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../../src/services/authApi", () => ({ fetchCurrentUser: vi.fn() }));
vi.mock("../../../src/services/hikeAlertApi", () => ({ fetchHikeAlerts: vi.fn() }));

//Each test has a staff member of its own, because the seen alerts are also kept in memory
let nextUserId = 500;
let staff;
const setUser = vi.fn();

const missing = (id, hikeId = id) => ({ id, kind: "missing", hoursLate: 2, hike: { id: hikeId } });
const returned = (id, hikeId = id) => ({ id, kind: "returned", hoursLate: null, hike: { id: hikeId } });

const apiError = (status, code) => Object.assign(new Error(code), { status, code });

//Inside act(), so React renders the answer of the check before the test goes on
const nextCheck = () => act(() => vi.advanceTimersByTimeAsync(ALERT_CHECK_INTERVAL));
const flush = () => act(() => vi.advanceTimersByTimeAsync(0));

function renderAlerts(user = staff) {
  useAuth.mockReturnValue({ user, setUser });
  return renderHook(() => useHikeAlerts());
}

let visibility = "visible";
function setVisibility(state) {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  localStorage.clear();
  nextUserId += 1;
  staff = { id: nextUserId, role: "warden", mustChangePassword: false };
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visibility,
  });
});

afterEach(() => {
  vi.useRealTimers();
  delete document.visibilityState;
});

describe("useHikeAlerts – who checks the alerts (MH-24)", () => {
  it.each([
    ["nobody is logged in", null],
    ["a hiker is logged in", { id: 1, role: "hiker" }],
    ["staff must change the temporary password", { id: 2, role: "employee", mustChangePassword: true }],
  ])("does not call the API when %s", async (_case, user) => {
    const { result } = renderAlerts(user);
    await nextCheck();

    expect(fetchHikeAlerts).not.toHaveBeenCalled();
    expect(result.current.alert).toBeNull();
  });

  it.each(["employee", "warden"])("checks at once and then every minute for an %s", async (role) => {
    fetchHikeAlerts.mockResolvedValue([]);
    renderAlerts({ ...staff, role });
    await flush();
    expect(fetchHikeAlerts).toHaveBeenCalledTimes(1);

    await nextCheck();
    expect(fetchHikeAlerts).toHaveBeenCalledTimes(2);

    await nextCheck();
    expect(fetchHikeAlerts).toHaveBeenCalledTimes(3);
  });

  it("stops checking when the component is unmounted", async () => {
    fetchHikeAlerts.mockResolvedValue([]);
    const { unmount } = renderAlerts();
    await flush();

    unmount();
    await nextCheck();

    expect(fetchHikeAlerts).toHaveBeenCalledTimes(1);
  });
});

describe("useHikeAlerts – showing the alerts (MH-24)", () => {
  it("shows a new alert and marks it as seen at once", async () => {
    fetchHikeAlerts.mockResolvedValue([missing(7)]);
    const { result } = renderAlerts();
    await flush();

    expect(result.current.alert).toEqual(missing(7));
    expect(result.current).toMatchObject({ position: 1, total: 1 });
    expect(readSeenAlertIds(staff.id)).toEqual(new Set([7]));
  });

  it("does not show an alert already seen in this browser", async () => {
    markAlertSeen(staff.id, 7);
    fetchHikeAlerts.mockResolvedValue([missing(7)]);
    const { result } = renderAlerts();
    await flush();

    expect(result.current.alert).toBeNull();
    expect(result.current.total).toBe(0);
  });

  it("does not show the same alert again at the next check", async () => {
    fetchHikeAlerts.mockResolvedValue([missing(7)]);
    const { result } = renderAlerts();
    await flush();
    act(() => result.current.acknowledge());

    await nextCheck();

    expect(result.current.alert).toBeNull();
  });

  it("shows the alerts one at a time, the missing ones first", async () => {
    fetchHikeAlerts.mockResolvedValue([returned(3), missing(8), missing(9)]);
    const { result } = renderAlerts();
    await flush();

    expect(result.current.alert.id).toBe(8);
    expect(result.current).toMatchObject({ position: 1, total: 3 });

    act(() => result.current.acknowledge());
    await flush();
    expect(result.current.alert.id).toBe(9);
    expect(result.current).toMatchObject({ position: 2, total: 3 });

    act(() => result.current.acknowledge());
    await flush();
    expect(result.current.alert.id).toBe(3);
    expect(result.current).toMatchObject({ position: 3, total: 3 });

    act(() => result.current.acknowledge());
    await flush();
    expect(result.current.alert).toBeNull();
    //The count starts again for the next alerts
    expect(result.current).toMatchObject({ position: 0, total: 0 });
  });

  it("marks only the alert on screen as seen, not the waiting ones", async () => {
    fetchHikeAlerts.mockResolvedValue([missing(8), missing(9)]);
    renderAlerts();
    await flush();

    expect(readSeenAlertIds(staff.id)).toEqual(new Set([8]));
  });

  it("keeps the alert on screen when a new one arrives, and shows the new one next", async () => {
    fetchHikeAlerts.mockResolvedValueOnce([missing(8)]);
    const { result } = renderAlerts();
    await flush();

    fetchHikeAlerts.mockResolvedValueOnce([missing(8), missing(12, 30)]);
    await nextCheck();
    expect(result.current.alert.id).toBe(8);
    expect(result.current).toMatchObject({ position: 1, total: 2 });

    act(() => result.current.acknowledge());
    await flush();
    expect(result.current.alert.id).toBe(12);
  });

  it("drops a waiting alert replaced by the next hourly alert of the same hike", async () => {
    fetchHikeAlerts.mockResolvedValueOnce([missing(8, 1), missing(9, 2)]);
    const { result } = renderAlerts();
    await flush();
    expect(result.current.alert.id).toBe(8);

    //Hike 2 is now 3 hours late: alert 15 replaces alert 9, which was never shown
    fetchHikeAlerts.mockResolvedValueOnce([missing(8, 1), { ...missing(15, 2), hoursLate: 3 }]);
    await nextCheck();
    expect(result.current.total).toBe(2);

    act(() => result.current.acknowledge());
    await flush();
    expect(result.current.alert).toMatchObject({ id: 15, hoursLate: 3 });

    act(() => result.current.acknowledge());
    await flush();
    expect(result.current.alert).toBeNull();
    expect(readSeenAlertIds(staff.id).has(9)).toBe(false);
  });

  it("drops a waiting missing alert when the hiker came back, and shows the return alert", async () => {
    fetchHikeAlerts.mockResolvedValueOnce([missing(8, 1), missing(9, 2)]);
    const { result } = renderAlerts();
    await flush();

    fetchHikeAlerts.mockResolvedValueOnce([missing(8, 1), returned(16, 2)]);
    await nextCheck();
    act(() => result.current.acknowledge());
    await flush();

    expect(result.current.alert).toEqual(returned(16, 2));
  });

  it("keeps the alert on screen even if it is no longer in the answer", async () => {
    fetchHikeAlerts.mockResolvedValueOnce([missing(8)]);
    const { result } = renderAlerts();
    await flush();

    fetchHikeAlerts.mockResolvedValueOnce([]);
    await nextCheck();

    expect(result.current.alert.id).toBe(8);
  });
});

describe("useHikeAlerts – tabs (MH-24)", () => {
  it("keeps the alerts of a hidden tab until it is visible", async () => {
    visibility = "hidden";
    fetchHikeAlerts.mockResolvedValue([missing(7)]);
    const { result } = renderAlerts();
    await flush();

    expect(result.current.alert).toBeNull();
    expect(result.current.total).toBe(1);
    expect(readSeenAlertIds(staff.id)).toEqual(new Set());

    setVisibility("visible");

    expect(result.current.alert.id).toBe(7);
    expect(readSeenAlertIds(staff.id)).toEqual(new Set([7]));
  });

  it("does not show an alert that another tab has already shown", async () => {
    visibility = "hidden";
    fetchHikeAlerts.mockResolvedValue([missing(7), missing(8)]);
    const { result } = renderAlerts();
    await flush();
    expect(result.current.total).toBe(2);

    //Another tab of the same browser shows alert 7
    markAlertSeen(staff.id, 7);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: seenAlertsKey(staff.id) }));
    });
    expect(result.current.total).toBe(1);

    setVisibility("visible");
    expect(result.current.alert.id).toBe(8);
  });

  it("ignores the storage changes of other keys", async () => {
    visibility = "hidden";
    fetchHikeAlerts.mockResolvedValue([missing(7)]);
    const { result } = renderAlerts();
    await flush();

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "something.else" }));
    });

    expect(result.current.total).toBe(1);
  });

  it("skips a waiting alert seen elsewhere just before it is shown", async () => {
    visibility = "hidden";
    fetchHikeAlerts.mockResolvedValue([missing(7)]);
    const { result } = renderAlerts();
    await flush();

    //Seen in another tab, but the storage event has not arrived yet
    markAlertSeen(staff.id, 7);
    setVisibility("visible");

    expect(result.current.alert).toBeNull();
    expect(result.current.total).toBe(0);
  });
});

describe("useHikeAlerts – errors and sign-out (MH-24)", () => {
  it("signs the user out on 401", async () => {
    fetchHikeAlerts.mockRejectedValue(apiError(401, "NOT_AUTHENTICATED"));
    renderAlerts();
    await flush();

    expect(setUser).toHaveBeenCalledWith(null);
  });

  it("asks for the password change on PASSWORD_CHANGE_REQUIRED", async () => {
    fetchHikeAlerts.mockRejectedValue(apiError(403, "PASSWORD_CHANGE_REQUIRED"));
    renderAlerts();
    await flush();

    const update = setUser.mock.calls[0][0];
    expect(update(staff)).toEqual({ ...staff, mustChangePassword: true });
    expect(update(null)).toBeNull();
    expect(fetchCurrentUser).not.toHaveBeenCalled();
  });

  it("reloads the user on 403, so a former staff member stops checking", async () => {
    const hiker = { id: staff.id, role: "hiker" };
    fetchHikeAlerts.mockRejectedValue(apiError(403, "FORBIDDEN_ROLE"));
    fetchCurrentUser.mockResolvedValue(hiker);
    renderAlerts();
    await flush();

    expect(fetchCurrentUser).toHaveBeenCalledTimes(1);
    expect(setUser).toHaveBeenCalledWith(hiker);
  });

  it("signs the user out when reloading the user after a 403 gives 401", async () => {
    fetchHikeAlerts.mockRejectedValue(apiError(403, "FORBIDDEN_ROLE"));
    fetchCurrentUser.mockRejectedValue(apiError(401, "NOT_AUTHENTICATED"));
    renderAlerts();
    await flush();

    expect(setUser).toHaveBeenCalledWith(null);
  });

  it("keeps the user when reloading the user after a 403 fails otherwise", async () => {
    fetchHikeAlerts.mockRejectedValue(apiError(403, "FORBIDDEN_ROLE"));
    fetchCurrentUser.mockRejectedValue(new TypeError("Failed to fetch"));
    renderAlerts();
    await flush();

    expect(setUser).not.toHaveBeenCalled();
  });

  it("tries again at the next check after a network or server error", async () => {
    fetchHikeAlerts.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    fetchHikeAlerts.mockRejectedValueOnce(apiError(500, "INTERNAL_ERROR"));
    fetchHikeAlerts.mockResolvedValueOnce([missing(7)]);
    const { result } = renderAlerts();
    await flush();
    await nextCheck();
    expect(result.current.alert).toBeNull();
    expect(setUser).not.toHaveBeenCalled();

    await nextCheck();

    expect(result.current.alert.id).toBe(7);
  });

  it("drops the alerts when the user signs out", async () => {
    fetchHikeAlerts.mockResolvedValue([missing(7), missing(8)]);
    const { result, rerender } = renderAlerts();
    await flush();
    expect(result.current.alert.id).toBe(7);

    useAuth.mockReturnValue({ user: null, setUser });
    rerender();

    expect(result.current).toMatchObject({ alert: null, position: 0, total: 0 });
    await nextCheck();
    expect(fetchHikeAlerts).toHaveBeenCalledTimes(1);
  });

  it("ignores the answer of a request sent before the user signed out", async () => {
    let answer;
    fetchHikeAlerts.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { result, rerender } = renderAlerts();

    useAuth.mockReturnValue({ user: null, setUser });
    rerender();
    await act(async () => answer([missing(7)]));

    expect(result.current.alert).toBeNull();
    expect(readSeenAlertIds(staff.id)).toEqual(new Set());
  });

  it("ignores a slow answer overtaken by a newer check", async () => {
    let slowAnswer;
    fetchHikeAlerts.mockReturnValueOnce(
      new Promise((resolve) => {
        slowAnswer = resolve;
      }),
    );
    fetchHikeAlerts.mockResolvedValueOnce([]);
    const { result } = renderAlerts();

    await nextCheck();
    await act(async () => slowAnswer([missing(7)]));

    expect(result.current.alert).toBeNull();
  });

  it("uses the seen alerts of the new user after a change of account", async () => {
    const other = { id: staff.id + 1000, role: "employee", mustChangePassword: false };
    markAlertSeen(staff.id, 7);
    fetchHikeAlerts.mockResolvedValue([missing(7)]);
    const { result, rerender } = renderAlerts();
    await flush();
    expect(result.current.alert).toBeNull();

    useAuth.mockReturnValue({ user: other, setUser });
    rerender();
    await flush();

    expect(result.current.alert.id).toBe(7);
    expect(readSeenAlertIds(other.id)).toEqual(new Set([7]));
  });
});

describe("useHikeAlerts – acknowledge", () => {
  it("returns the same acknowledge function between renders", async () => {
    fetchHikeAlerts.mockResolvedValue([missing(7)]);
    const { result } = renderAlerts();
    const first = result.current.acknowledge;
    await flush();

    expect(result.current.alert).not.toBeNull();
    expect(result.current.acknowledge).toBe(first);
  });
});
