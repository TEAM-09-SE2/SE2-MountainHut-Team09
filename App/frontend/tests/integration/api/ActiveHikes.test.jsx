import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../../src/App";
import { API_ORIGIN } from "../../../src/api/apiOrigin";

const API = `${API_ORIGIN}/api/v1`;
const ACTIVE_HIKES_URL = `${API}/staff/hikes/active`;
const REFRESH_INTERVAL = 60 * 1000;
//11:00 in hut time (CET)
const NOW = new Date("2026-11-01T10:00:00.000Z");

const staffUser = (role = "employee") => ({ id: 12, firstName: "Ada", role, mustChangePassword: false });
const activeHike = () => ({
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2026-11-01T06:00:00.000Z",
  expectedReturnAt: "2026-11-01T16:00:00.000Z",
  overdue: false,
  missing: false,
  partySize: 3,
  hiker: { id: 4, firstName: "Anna", lastName: "Neri", phone: "3331234567" },
});
const apiError = (status, error, message = "Request failed") =>
  Response.json({ error, message }, { status });

// Run the real app, routing, auth provider and API clients. Replace only HTTP.
// `me` is the user of GET /auth/me, or a function called on each request;
// `activeHikes(n)` answers the n-th GET /staff/hikes/active.
function fakeApi({ me = staffUser(), activeHikes }) {
  let hikesRequests = 0;
  const fetchMock = vi.fn(async (url, options = {}) => {
    const route = `${options.method ?? "GET"} ${String(url).slice(API.length)}`;
    if (route === "GET /auth/me") {
      return Response.json(typeof me === "function" ? me() : me);
    }
    if (route === "GET /staff/hikes/active") {
      hikesRequests += 1;
      return activeHikes(hikesRequests);
    }
    //MH-24: the alerts that every staff page checks
    if (route === "GET /staff/hike-alerts") return Response.json([]);
    throw new Error(`Unexpected request: ${url} (${route})`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function openApp() {
  window.history.replaceState(null, "", "/staff/hikes");
  render(<App />);
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}

const requestsTo = (fetchMock, url) => fetchMock.mock.calls.filter(([calledUrl]) => calledUrl === url);
const advance = (ms) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  //Fake clock that still moves with real time, so findBy* keeps polling
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const hikerName = () => screen.queryByRole("heading", { name: "Anna Neri" });

describe("Active hikes API client", () => {
  describe("request", () => {
    it("asks GET /staff/hikes/active with the session cookie and no body, after reading the user", async () => {
      const fetchMock = fakeApi({ activeHikes: () => Response.json([activeHike()]) });
      openApp();

      await screen.findByRole("heading", { name: "Anna Neri" });
      //The MH-24 alerts are checked on every staff page and are not part of this list
      const calls = fetchMock.mock.calls
        .map(([url]) => url)
        .filter((url) => url !== `${API}/staff/hike-alerts`);
      expect(calls).toEqual([`${API}/auth/me`, ACTIVE_HIKES_URL]);
      const [, options] = requestsTo(fetchMock, ACTIVE_HIKES_URL)[0];
      //The signal lets a newer request cancel this one
      expect(options).toEqual({
        method: "GET",
        credentials: "include",
        signal: expect.any(AbortSignal),
      });
    });

    it("parses the JSON list and shows the fields of the contract", async () => {
      fakeApi({ activeHikes: () => Response.json([activeHike()]) });
      openApp();

      expect(await screen.findByRole("heading", { name: "Anna Neri" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "3331234567" })).toHaveAttribute("href", "tel:3331234567");
      expect(screen.getByText("Monviso summit")).toBeInTheDocument();
      expect(screen.getByText("Via the Chiaretto lake")).toBeInTheDocument();
      expect(screen.getByText("Viso Mozzo")).toBeInTheDocument();
    });
  });

  describe("authentication and role errors", () => {
    it("sends the user to the login page on 401 NOT_AUTHENTICATED", async () => {
      fakeApi({ activeHikes: () => apiError(401, "NOT_AUTHENTICATED", "Login required") });
      openApp();

      expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
      expect(window.location.pathname).toBe("/login");
    });

    it("sends the user to the password change on 403 PASSWORD_CHANGE_REQUIRED", async () => {
      fakeApi({ activeHikes: () => apiError(403, "PASSWORD_CHANGE_REQUIRED", "Change your password") });
      openApp();

      expect(await screen.findByRole("heading", { name: "Choose your password" })).toBeInTheDocument();
      expect(window.location.pathname).toBe("/change-password");
    });

    it("reads the user again on 403 FORBIDDEN_ROLE and leaves the page when the role is no longer staff", async () => {
      const roles = ["employee", "hiker"];
      const fetchMock = fakeApi({
        me: () => staffUser(roles.shift()),
        activeHikes: () => apiError(403, "FORBIDDEN_ROLE", "Staff only"),
      });
      openApp();

      expect(await screen.findByRole("heading", { name: /high-altitude hospitality/i })).toBeInTheDocument();
      expect(window.location.pathname).toBe("/");
      expect(requestsTo(fetchMock, `${API}/auth/me`)).toHaveLength(2);
    });

    it("removes the list already shown when a refresh gets 403 FORBIDDEN_ROLE", async () => {
      fakeApi({
        activeHikes: (n) =>
          n === 1 ? Response.json([activeHike()]) : apiError(403, "FORBIDDEN_ROLE", "Staff only"),
      });
      const user = openApp();
      await screen.findByRole("heading", { name: "Anna Neri" });

      await user.click(screen.getByRole("button", { name: "Refresh" }));

      expect(await screen.findByRole("alert")).toHaveTextContent("Only staff can see the active hikes.");
      expect(hikerName()).not.toBeInTheDocument();
      expect(screen.queryByText(/may be out of date/)).not.toBeInTheDocument();
    });
  });

  describe("server and network errors", () => {
    it("shows the server error message on a 500 JSON answer", async () => {
      fakeApi({ activeHikes: () => apiError(500, "INTERNAL_ERROR", "db down") });
      openApp();

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Something went wrong on our side while loading the active hikes.",
      );
    });

    it("falls back to a generic message when the error body is not JSON", async () => {
      fakeApi({ activeHikes: () => new Response("<html>Cannot GET</html>", { status: 404 }) });
      openApp();

      expect(await screen.findByRole("alert")).toHaveTextContent("An unexpected error occurred.");
    });

    it("shows the connection message when the request does not reach the server", async () => {
      fakeApi({
        activeHikes: () => Promise.reject(new TypeError("Failed to fetch")),
      });
      openApp();

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "We could not reach the server. Check your connection and try again.",
      );
    });
  });

  describe("polling", () => {
    it("requests the list again every minute while the page is open", async () => {
      const fetchMock = fakeApi({ activeHikes: () => Response.json([activeHike()]) });
      openApp();
      await screen.findByRole("heading", { name: "Anna Neri" });

      await advance(REFRESH_INTERVAL);
      await advance(REFRESH_INTERVAL);

      await waitFor(() => expect(requestsTo(fetchMock, ACTIVE_HIKES_URL)).toHaveLength(3));
    });
  });
});
