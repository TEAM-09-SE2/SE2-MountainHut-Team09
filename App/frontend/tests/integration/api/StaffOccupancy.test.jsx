import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../../src/App";
import { API_ORIGIN } from "../../../src/api/apiOrigin";
import { fetchCurrentUser } from "../../../src/services/authApi";

vi.mock("../../../src/services/authApi", async (importOriginal) => ({
  ...await importOriginal(),
  fetchCurrentUser: vi.fn(),
}));

const API = `${API_ORIGIN}/api/v1`;
const TODAY = "2026-12-03";
const FRIDAY = "2026-12-04";
const WEEK = `${API}/staff/occupancy?from=2026-11-30&to=2026-12-06`;
const DAY = `${API}/staff/occupancy?from=${FRIDAY}&to=${FRIDAY}`;
const EMPLOYEE = { id: 7, firstName: "Ada", lastName: "Lovelace", role: "employee", mustChangePassword: false };
const HIKE_ALERTS = `${API}/staff/hike-alerts`;

// Every staff page also polls the MH-24 alerts: they get an empty list, and every other
// request goes to apiFetch, so the tests below see only the occupancy and booking requests.
let apiFetch;

function slot(id, startAt, endAt, bookedSeats, totalSeats) {
  const freeSeats = totalSeats - bookedSeats;
  return {
    id, startAt, endAt, bookedSeats, totalSeats, freeSeats, reservationCount: 2,
    tables: [{ tableNumber: 1, seats: totalSeats, bookedSeats, freeSeats }],
  };
}

const LUNCH = slot(12, `${FRIDAY}T11:00:00Z`, `${FRIDAY}T12:00:00Z`, 16, 20);
const DINNER = slot(13, `${FRIDAY}T18:00:00Z`, `${FRIDAY}T19:00:00Z`, 20, 20);
const LATE = slot(14, `${FRIDAY}T20:00:00Z`, `${FRIDAY}T21:00:00Z`, 5, 16);
const PAST = slot(11, "2026-12-02T11:00:00Z", "2026-12-02T12:00:00Z", 4, 8);

function openOccupancy(query = "") {
  window.history.replaceState({}, "", `/staff/occupancy${query}`);
  render(<App />);
  return userEvent.setup();
}

beforeEach(() => {
  window.history.replaceState({}, "", "/");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T09:00:00Z`));
  apiFetch = vi.fn();
  vi.stubGlobal("fetch", vi.fn((url, options) => (
    String(url) === HIKE_ALERTS ? Promise.resolve(Response.json([])) : apiFetch(url, options)
  )));
  fetchCurrentUser.mockResolvedValue(EMPLOYEE);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("staff occupancy", () => {
  it("opens the current week from staff home, selects a slot and switches to its day", async () => {
    apiFetch.mockResolvedValueOnce(Response.json([])); 
    apiFetch.mockResolvedValueOnce(Response.json([PAST, LUNCH, DINNER, LATE]));
    apiFetch.mockResolvedValueOnce(Response.json([LUNCH, DINNER, LATE]));
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("link", { name: /View occupancy/i }));

    const grid = await screen.findByRole("table", { name: /booked and free seats/i });
    expect(apiFetch).toHaveBeenNthCalledWith(
      2,
      WEEK,
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
    expect(within(grid).getByRole("button", { name: /4 of 8 seats booked.*Concluded/ })).toBeVisible();
    const lunch = within(grid).getByRole("button", { name: /16 of 20 seats booked, 4 free, 2 bookings.*Almost full/ });
    await user.click(lunch);

    expect(lunch).toHaveAttribute("aria-pressed", "true");
    expect(new URLSearchParams(window.location.search).get("slot")).toBe("12");
    expect(screen.getByText("Table 1")).toBeVisible();
    expect(screen.getByRole("link", { name: "See the bookings of this slot" }))
      .toHaveAttribute("href", `/staff/bookings?date=${FRIDAY}&slot=12`);

    await user.click(screen.getByRole("button", { name: "Day" }));

    const dailyTotal = await screen.findByRole("region", { name: "Daily total" });
    expect(dailyTotal).toHaveTextContent("41 seats booked out of 56");
    expect(screen.getByRole("list", { name: "Slots of the day" })).toBeVisible();
    expect(screen.getAllByRole("link", { name: "Bookings of this slot" })).toHaveLength(3);
    expect(window.location.search).toBe(`?view=day&date=${FRIDAY}`);
    expect(apiFetch).toHaveBeenLastCalledWith(DAY, expect.objectContaining({ method: "GET" }));
  });

  it("shows a narrow week as a list and opens filtered bookings from a deep-linked slot", async () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    apiFetch.mockImplementation(async (url) => {
      if (url === WEEK || url === `${API}/slots?date=${FRIDAY}`) return Response.json([LUNCH]);
      return Response.json([]);
    });
    const user = openOccupancy(`?view=week&date=${FRIDAY}&slot=12`);

    expect(await screen.findByRole("button", { name: /16 of 20 seats booked/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getAllByText("No slot on this day")).toHaveLength(6);
    await user.click(screen.getByRole("link", { name: "See the bookings of this slot" }));

    expect(await screen.findByRole("heading", { name: "Bookings" })).toBeVisible();
    expect(await screen.findByLabelText("Day")).toHaveValue(FRIDAY);
    await waitFor(() => expect(screen.getByLabelText("Slot")).toHaveValue("12"));
    expect(apiFetch).toHaveBeenCalledWith(
      `${API}/reservations?date=${FRIDAY}&slotId=12`,
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("dims the previous snapshot on refresh, removes it on error and shows fresh counts on retry", async () => {
    let finishRefresh;
    apiFetch.mockResolvedValueOnce(Response.json([LUNCH]));
    apiFetch.mockReturnValueOnce(new Promise((resolve) => { finishRefresh = resolve; }));
    apiFetch.mockResolvedValueOnce(Response.json([{ ...LUNCH, bookedSeats: 20, freeSeats: 0 }]));
    fetchCurrentUser.mockResolvedValue({ ...EMPLOYEE, role: "warden" });
    const user = openOccupancy(`?view=day&date=${FRIDAY}`);
    const dailyTotal = await screen.findByRole("region", { name: "Daily total" });
    expect(dailyTotal).toHaveTextContent("16 seats booked out of 20");
    expect(screen.getByText("Updated at 10:00")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(dailyTotal.closest("[aria-busy]")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Refresh" })).toBeDisabled();
    await act(async () => finishRefresh(Response.json({ error: "INTERNAL_ERROR" }, { status: 500 })));
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not load the occupancy");
    expect(dailyTotal).not.toBeInTheDocument();
    expect(screen.queryByText(/Updated at/)).not.toBeInTheDocument();

    vi.setSystemTime(new Date(`${TODAY}T09:15:00Z`));
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("20 seats booked out of 20")).toBeVisible();
    expect(screen.getByText("Updated at 10:15")).toBeVisible();
    expect(apiFetch.mock.calls.map(([url]) => url)).toEqual([DAY, DAY, DAY]);
  });

  it("aborts an old period and ignores its late response after navigating to an empty day", async () => {
    let finishFirstRequest;
    apiFetch.mockReturnValueOnce(new Promise((resolve) => { finishFirstRequest = resolve; }));
    apiFetch.mockResolvedValueOnce(Response.json([]));
    apiFetch.mockResolvedValueOnce(Response.json([]));
    const user = openOccupancy(`?view=day&date=${FRIDAY}`);
    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(1));
    const firstSignal = apiFetch.mock.calls[0][1].signal;

    await user.click(screen.getByRole("button", { name: "Next day" }));
    expect(await screen.findByText("No slots on this day.")).toBeVisible();
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Time slots" }))
      .toHaveAttribute("href", "/staff/slots");
    expect(firstSignal.aborted).toBe(true);
    await act(async () => finishFirstRequest(Response.json([LUNCH])));
    expect(screen.getByText("No slots on this day.")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(apiFetch.mock.calls.map(([url]) => url)).toEqual([
      DAY,
      `${API}/staff/occupancy?from=2026-12-05&to=2026-12-05`,
      `${API}/staff/occupancy?from=${TODAY}&to=${TODAY}`,
    ]);
  });

  it("redirects a hiker without requesting staff occupancy", async () => {
    fetchCurrentUser.mockResolvedValue({ ...EMPLOYEE, role: "hiker" });
    openOccupancy();

    await waitFor(() => expect(window.location.pathname).toBe("/"));
    expect(screen.queryByRole("heading", { name: "Slot occupancy" })).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });
});
