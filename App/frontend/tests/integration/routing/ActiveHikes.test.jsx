import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../../src/App";
import { API_ORIGIN } from "../../../src/api/apiOrigin";

const API = `${API_ORIGIN}/api/v1`;
const ACTIVE_HIKES_URL = `${API}/staff/hikes/active`;

const staffUser = (role = "employee", extra = {}) => ({
  id: 12,
  firstName: "Ada",
  role,
  mustChangePassword: false,
  ...extra,
});
const activeHike = () => ({
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: [],
  departureAt: "2026-11-01T06:00:00.000Z",
  expectedReturnAt: "2026-11-01T16:00:00.000Z",
  overdue: false,
  missing: false,
  partySize: 3,
  hiker: { id: 4, firstName: "Anna", lastName: "Neri", phone: "3331234567" },
});

// Run the real app, routing, auth provider and API clients. Replace only HTTP.
// `me` null: not logged in.
function fakeApi({ me = staffUser(), activeHikes = () => Response.json([]) } = {}) {
  const fetchMock = vi.fn(async (url, options = {}) => {
    const route = `${options.method ?? "GET"} ${String(url).slice(API.length)}`;
    if (route === "GET /auth/me") {
      return me
        ? Response.json(me)
        : Response.json({ error: "NOT_AUTHENTICATED" }, { status: 401 });
    }
    if (route === "GET /staff/hikes/active") return activeHikes();
    //MH-24: the alerts that every staff page checks
    if (route === "GET /staff/hike-alerts") return Response.json([]);
    throw new Error(`Unexpected request: ${url} (${route})`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function openApp(path) {
  window.history.replaceState(null, "", path);
  render(<App />);
  return userEvent.setup();
}

const requestsTo = (fetchMock, url) => fetchMock.mock.calls.filter(([calledUrl]) => calledUrl === url);

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("Active hikes route and navigation", () => {
  it.each(["employee", "warden"])("opens the active hikes from the staff home as a %s", async (role) => {
    fakeApi({ me: staffUser(role), activeHikes: () => Response.json([activeHike()]) });
    const user = openApp("/");

    const main = await screen.findByRole("main");
    await user.click(within(main).getByRole("link", { name: /Active hikes/i }));

    expect(await screen.findByRole("heading", { name: "Active hikes", level: 1 })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/staff/hikes");
    expect(await screen.findByRole("heading", { name: "Anna Neri" })).toBeInTheDocument();
  });

  it("opens the active hikes from the staff navigation bar", async () => {
    fakeApi({ activeHikes: () => Response.json([]) });
    const user = openApp("/");

    const [link] = await screen.findAllByRole("link", { name: "Active hikes" });
    expect(link).toHaveAttribute("href", "/staff/hikes");
    await user.click(link);

    expect(await screen.findByRole("heading", { name: "No active hikes" })).toBeInTheDocument();
  });

  it("does not show the Active hikes link to a hiker", async () => {
    fakeApi({ me: staffUser("hiker") });
    openApp("/");

    await screen.findByRole("heading", { name: /high-altitude hospitality/i });
    expect(screen.queryByRole("link", { name: "Active hikes" })).not.toBeInTheDocument();
  });

  it.each([
    [null, "/login", "Welcome back"],
    ["hiker", "/", /high-altitude hospitality/i],
  ])("sends role %s away from /staff/hikes without asking for the hikes", async (role, path, heading) => {
    const fetchMock = fakeApi({ me: role && staffUser(role) });
    openApp("/staff/hikes");

    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
    expect(window.location.pathname).toBe(path);
    expect(requestsTo(fetchMock, ACTIVE_HIKES_URL)).toHaveLength(0);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`${API}/auth/me`]);
  });

  it("sends a user with a temporary password to the password change before the hikes are read", async () => {
    const fetchMock = fakeApi({ me: staffUser("employee", { mustChangePassword: true }) });
    openApp("/staff/hikes");

    expect(await screen.findByRole("heading", { name: "Choose your password" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/change-password");
    expect(requestsTo(fetchMock, ACTIVE_HIKES_URL)).toHaveLength(0);
  });
});
