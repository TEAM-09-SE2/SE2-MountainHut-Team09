import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../../src/App";
import { API_ORIGIN } from "../../../src/api/apiOrigin";

//MH-22: App -> routes and session -> My hikes -> hikeApi -> fetch. Only the network is faked,
//so the requests, the error codes and the answers go through the real API client.

const API = `${API_ORIGIN}/api/v1`;

const ANNA = {
  id: 4,
  email: "anna@example.com",
  firstName: "Anna",
  lastName: "Neri",
  role: "hiker",
  mustChangePassword: false,
};

const hike = (overrides) => ({
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2030-07-10T05:00:00.000Z",
  expectedReturnAt: "2030-07-10T15:00:00.000Z",
  createdAt: "2030-07-08T18:00:00.000Z",
  completedAt: null,
  status: "in_progress",
  overdue: false,
  ...overrides,
});

const PLANNED = hike({
  id: 22,
  destination: "Viso Mozzo",
  departureAt: "2030-07-16T05:00:00.000Z",
  expectedReturnAt: "2030-07-16T14:00:00.000Z",
  status: "planned",
});
const OVERDUE = hike({ id: 18, overdue: true });
const COMPLETED = hike({
  id: 12,
  destination: "Punta Udine",
  departureAt: "2030-07-01T05:00:00.000Z",
  expectedReturnAt: "2030-07-01T13:00:00.000Z",
  completedAt: "2030-07-01T12:45:00.000Z",
  status: "completed",
});
const CANCELLED = hike({
  id: 11,
  destination: "Monte Thabor",
  departureAt: "2030-06-20T05:00:00.000Z",
  expectedReturnAt: "2030-06-20T13:00:00.000Z",
  completedAt: "2030-06-19T17:00:00.000Z",
  status: "cancelled",
});

const closed = (item, status, completedAt) => ({ ...item, status, completedAt, overdue: false });

const json = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

//Answers each request with the handler of the first matching "METHOD path" prefix
function fakeApi(routes) {
  const fetchMock = vi.fn(async (url, options = {}) => {
    const method = options.method ?? "GET";
    const path = String(url).replace(API, "");
    const key = Object.keys(routes).find((route) => {
      const [routeMethod, routePath] = route.split(" ");
      return routeMethod === method && path.startsWith(routePath);
    });
    if (!key) throw new Error(`Unexpected request: ${method} ${path}`);
    return routes[key](path, options);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const requests = (fetchMock, method, path) =>
  fetchMock.mock.calls.filter(
    ([url, options = {}]) => (options.method ?? "GET") === method && String(url) === `${API}${path}`,
  );

function openMyHikes() {
  window.history.replaceState({}, "", "/my-hikes");
  render(<App />);
  return userEvent.setup();
}

async function confirmFromCard(user, card, action) {
  await user.click(within(card).getByRole("button", { name: action }));
  const dialog = screen.getByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: action }));
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("MH-22 confirm safe arrival – My hikes", () => {
  it("cancels a planned hike and completes an overdue one with POST /hikes/:id/complete", async () => {
    const fetchMock = fakeApi({
      "GET /auth/me": () => json(ANNA),
      "GET /me/hikes": () => json([PLANNED, OVERDUE, COMPLETED, CANCELLED]),
      "POST /hikes/22/complete": () => json(closed(PLANNED, "cancelled", "2030-07-09T18:10:00.000Z")),
      "POST /hikes/18/complete": () => json(closed(OVERDUE, "completed", "2030-07-10T15:35:00.000Z")),
    });
    const user = openMyHikes();

    const planned = await screen.findByTestId("hike-22");
    const overdue = screen.getByTestId("hike-18");
    expect(within(screen.getByTestId("hike-12")).queryByRole("button")).toBeNull();
    expect(screen.getByTestId("hike-12")).toHaveTextContent("Completed on Monday, 1 July 2030, 14:45");
    expect(within(screen.getByTestId("hike-11")).queryByRole("button")).toBeNull();
    expect(screen.getByTestId("hike-11")).toHaveTextContent("Cancelled on Wednesday, 19 June 2030, 19:00");
    expect(overdue).toHaveTextContent(/past its expected return time/);

    await confirmFromCard(user, planned, "Cancel hike");

    expect(await within(planned).findByText("Planned hike cancelled.")).toBeInTheDocument();
    expect(planned).toHaveTextContent("Cancelled on Tuesday, 9 July 2030, 20:10");
    expect(within(planned).queryByRole("button")).toBeNull();
    const [cancelRequest] = requests(fetchMock, "POST", "/hikes/22/complete");
    expect(cancelRequest[1]).toEqual({ method: "POST", credentials: "include" });

    await confirmFromCard(user, overdue, "Mark as completed");

    expect(await within(overdue).findByText("Hike marked as safely completed.")).toBeInTheDocument();
    expect(overdue).toHaveTextContent("Completed on Wednesday, 10 July 2030, 17:35");
    expect(overdue).not.toHaveTextContent(/past its expected return time/);
    expect(within(overdue).queryByRole("button")).toBeNull();
    expect(requests(fetchMock, "POST", "/hikes/18/complete")).toHaveLength(1);
    expect(requests(fetchMock, "GET", "/me/hikes")).toHaveLength(1);
  });

  it("reloads the list with the saved state when another tab already closed the hike", async () => {
    let listCalls = 0;
    const fetchMock = fakeApi({
      "GET /auth/me": () => json(ANNA),
      "GET /me/hikes": () =>
        json(listCalls++ === 0 ? [OVERDUE] : [closed(OVERDUE, "completed", "2030-07-10T15:30:00.000Z")]),
      "POST /hikes/18/complete": () =>
        json({ error: "HIKE_ALREADY_COMPLETED", message: "The hike is already completed." }, 409),
    });
    const user = openMyHikes();
    const card = await screen.findByTestId("hike-18");

    await confirmFromCard(user, card, "Mark as completed");

    expect(await within(card).findByText("Completed on Wednesday, 10 July 2030, 17:30")).toBeInTheDocument();
    expect(card).toHaveTextContent("This hike has already been marked as completed or cancelled.");
    expect(card).not.toHaveTextContent("Hike marked as safely completed.");
    expect(within(card).queryByRole("button")).toBeNull();
    expect(requests(fetchMock, "GET", "/me/hikes")).toHaveLength(2);
  });

  it("keeps the hike in progress after a network failure and saves it on the next try", async () => {
    let attempts = 0;
    const fetchMock = fakeApi({
      "GET /auth/me": () => json(ANNA),
      "GET /me/hikes": () => json([OVERDUE]),
      "POST /hikes/18/complete": () => {
        if (attempts++ === 0) throw new TypeError("Failed to fetch");
        return json(closed(OVERDUE, "completed", "2030-07-10T15:35:00.000Z"));
      },
    });
    const user = openMyHikes();
    const card = await screen.findByTestId("hike-18");

    await confirmFromCard(user, card, "Mark as completed");

    expect(await within(card).findByRole("alert")).toHaveTextContent(
      "We could not reach the server. Check your connection and try again.",
    );
    expect(card).toHaveTextContent("In progress");
    expect(card).toHaveTextContent(/past its expected return time/);

    await confirmFromCard(user, card, "Mark as completed");

    expect(await within(card).findByText("Hike marked as safely completed.")).toBeInTheDocument();
    expect(within(card).queryByRole("alert")).toBeNull();
    expect(requests(fetchMock, "POST", "/hikes/18/complete")).toHaveLength(2);
    expect(requests(fetchMock, "GET", "/me/hikes")).toHaveLength(1);
  });

  it("sends an expired session to the login page and brings the hiker back to the hike, still open", async () => {
    let signedIn = false;
    const fetchMock = fakeApi({
      "GET /auth/me": () => json(ANNA),
      "GET /me/hikes": () => json([OVERDUE]),
      "POST /auth/login": () => {
        signedIn = true;
        return json(ANNA);
      },
      "POST /hikes/18/complete": () =>
        signedIn
          ? json(closed(OVERDUE, "completed", "2030-07-10T15:35:00.000Z"))
          : json({ error: "NOT_AUTHENTICATED", message: "Authentication required." }, 401),
    });
    const user = openMyHikes();

    await confirmFromCard(user, await screen.findByTestId("hike-18"), "Mark as completed");

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByText("Hike marked as safely completed.")).toBeNull();
    await user.type(screen.getByLabelText("Email"), "anna@example.com");
    await user.type(screen.getByLabelText("Password"), "Hiker123!");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const card = await screen.findByTestId("hike-18");
    expect(window.location.pathname).toBe("/my-hikes");
    expect(card).toHaveTextContent("In progress");

    await confirmFromCard(user, card, "Mark as completed");

    expect(await within(card).findByText("Hike marked as safely completed.")).toBeInTheDocument();
    expect(requests(fetchMock, "POST", "/hikes/18/complete")).toHaveLength(2);
  });

  it("sends a hiker who must change the temporary password to the password page first", async () => {
    const fetchMock = fakeApi({
      "GET /auth/me": () => json(ANNA),
      "GET /me/hikes": () => json([PLANNED]),
      "POST /hikes/22/complete": () =>
        json({ error: "PASSWORD_CHANGE_REQUIRED", message: "Change your password first." }, 403),
    });
    const user = openMyHikes();

    await confirmFromCard(user, await screen.findByTestId("hike-22"), "Cancel hike");

    expect(await screen.findByRole("heading", { name: "Choose your password" })).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe("/change-password"));
    expect(screen.queryByTestId("hike-22")).toBeNull();
    expect(requests(fetchMock, "POST", "/hikes/22/complete")).toHaveLength(1);
  });
});
