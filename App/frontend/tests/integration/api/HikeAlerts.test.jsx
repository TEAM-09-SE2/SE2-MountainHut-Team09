import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../../src/App";
import { API_ORIGIN } from "../../../src/api/apiOrigin";
import { ALERT_CHECK_INTERVAL } from "../../../src/hooks/useHikeAlerts";

const API = `${API_ORIGIN}/api/v1`;
const ALERTS = "GET /staff/hike-alerts";

const hike = {
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake"],
  departureAt: "2026-12-15T06:00:00.000Z",
  expectedReturnAt: "2026-12-15T14:40:00.000Z",
  partySize: 2,
  hiker: { firstName: "Paolo", lastName: "Gallo", phone: "3337654321" },
};

const missing = (id, hoursLate = 2) => ({
  id,
  kind: "missing",
  hoursLate,
  createdAt: "2026-12-15T16:40:00.000Z",
  hike,
});

const returned = (id) => ({
  id,
  kind: "returned",
  hoursLate: null,
  createdAt: "2026-12-15T17:10:00.000Z",
  hike: { ...hike, completedAt: "2026-12-15T17:05:00.000Z" },
});

const staff = (role = "warden", extra = {}) => ({
  id: 12,
  role,
  firstName: "Marco",
  lastName: "Rossi",
  mustChangePassword: false,
  ...extra,
});

// Run the real app, routing, auth provider and API clients. Replace only HTTP.
// `alerts` is the list of answers of GET /staff/hike-alerts: the last one repeats.
function fakeApi({ user = staff(), alerts = [[]] } = {}) {
  const answers = [...alerts];
  const fetchMock = vi.fn(async (url, options = {}) => {
    const path = String(url).slice(API.length);
    const route = `${options.method ?? "GET"} ${path}`;
    if (route === "GET /auth/me") {
      return user
        ? Response.json(user)
        : Response.json({ error: "NOT_AUTHENTICATED" }, { status: 401 });
    }
    if (route === "POST /auth/logout") return new Response(null, { status: 204 });
    if (route === ALERTS) {
      const answer = answers.length > 1 ? answers.shift() : answers[0];
      return answer instanceof Response ? answer : Response.json(answer);
    }
    throw new Error(`Unexpected request: ${route}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function openApp(path = "/") {
  window.history.replaceState(null, "", path);
  const container = document.createElement("div");
  container.id = "root";
  document.body.append(container);
  render(<App />, { container });
  return { user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }), container };
}

const alertChecks = (fetchMock) =>
  fetchMock.mock.calls.filter(([url]) => String(url) === `${API}/staff/hike-alerts`).length;

//Lets the effects run: the request answers, and the open dialog locks the page and takes the focus
const settle = () => act(() => vi.advanceTimersByTimeAsync(0));

async function findAlert(name) {
  const dialog = await screen.findByRole("alertdialog", name ? { name } : undefined);
  await settle();
  return dialog;
}

const nextCheck = () => act(() => vi.advanceTimersByTimeAsync(ALERT_CHECK_INTERVAL));

const error = (status, code) => Response.json({ error: code }, { status });

beforeEach(() => {
  //The clock moves on its own, so the page loads; the checks every minute are moved by hand
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-12-15T18:00:00.000Z"));
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  document.getElementById("root")?.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("MH-24 hike alerts in the app", () => {
  it("pops up a missing hiker alert over the staff page", async () => {
    fakeApi({ alerts: [[missing(41, 3)]] });
    const { container } = openApp("/");

    const dialog = await findAlert("Paolo Gallo has not come back");
    expect(within(dialog).getByText("3 hours late")).toBeInTheDocument();
    expect(within(dialog).getByText("Missing hiker · Alert at 17:40")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: /3337654321/ })).toHaveAttribute(
      "href",
      "tel:3337654321",
    );
    expect(within(dialog).getByText("2 people")).toBeInTheDocument();
    expect(within(dialog).getByText("Monviso summit")).toBeInTheDocument();
    //The page behind cannot be used while the alert is open
    expect(container).toHaveAttribute("inert");
  });

  it("closes the alert on Acknowledge and does not show it again", async () => {
    const fetchMock = fakeApi({ alerts: [[missing(41)]] });
    const { user, container } = openApp("/");
    const dialog = await findAlert();

    await user.click(within(dialog).getByRole("button", { name: "Acknowledge" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(container).not.toHaveAttribute("inert");

    await nextCheck();
    expect(alertChecks(fetchMock)).toBe(2);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("does not show an alert again after a reload of the page", async () => {
    fakeApi({ alerts: [[missing(41)]] });
    openApp("/");
    expect(await findAlert()).toBeInTheDocument();

    //A reload: the app starts again, the alerts seen stay in the browser
    cleanup();
    document.getElementById("root")?.remove();
    const fetchMock = fakeApi({ alerts: [[missing(41)]] });
    openApp("/");
    await settle();

    expect(alertChecks(fetchMock)).toBe(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("shows a new alert at the next check, a minute later", async () => {
    const fetchMock = fakeApi({ alerts: [[], [missing(41, 2)], [missing(42, 3)]] });
    const { user } = openApp("/");
    await settle();
    expect(alertChecks(fetchMock)).toBe(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    await nextCheck();
    const first = await findAlert();
    expect(within(first).getByText("2 hours late")).toBeInTheDocument();
    await user.click(within(first).getByRole("button", { name: "Acknowledge" }));

    //An hour later the API has the next alert of the same hike
    await nextCheck();
    const second = await findAlert();
    expect(within(second).getByText("3 hours late")).toBeInTheDocument();
  });

  it("shows several alerts one after the other, the missing ones first", async () => {
    fakeApi({ alerts: [[returned(50), missing(41, 6)]] });
    const { user } = openApp("/");

    const first = await findAlert("Paolo Gallo has not come back");
    expect(within(first).getByText("1 of 2")).toBeInTheDocument();
    expect(within(first).getByText("At least 6 hours late")).toBeInTheDocument();
    expect(first).toHaveTextContent("This is the last alert");
    await user.click(within(first).getByRole("button", { name: "Acknowledge" }));

    const second = await findAlert("Paolo Gallo is back");
    expect(within(second).getByText("2 of 2")).toBeInTheDocument();
    expect(within(second).getByText("No follow-up action is required.")).toBeInTheDocument();
    await user.click(within(second).getByRole("button", { name: "OK" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("acknowledges with Escape", async () => {
    fakeApi({ alerts: [[missing(41)]] });
    const { user } = openApp("/");
    await findAlert();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("links to the active hikes page and closes the alert", async () => {
    fakeApi({ alerts: [[missing(41)]] });
    const { user } = openApp("/");
    const dialog = await findAlert();
    const link = within(dialog).getByRole("link", { name: "Open active hikes" });

    expect(link).toHaveAttribute("href", "/staff/hikes");
    await user.click(link);

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it.each(["employee", "warden"])("shows the alerts to an %s", async (role) => {
    fakeApi({ user: staff(role), alerts: [[missing(41)]] });
    openApp("/");

    expect(await findAlert()).toBeInTheDocument();
  });

  it("never checks the alerts for a hiker", async () => {
    const fetchMock = fakeApi({ user: staff("hiker"), alerts: [[missing(41)]] });
    openApp("/");
    await settle();
    await nextCheck();

    expect(alertChecks(fetchMock)).toBe(0);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("never checks the alerts for a visitor who is not logged in", async () => {
    const fetchMock = fakeApi({ user: null, alerts: [[missing(41)]] });
    openApp("/");
    await settle();
    await nextCheck();

    expect(alertChecks(fetchMock)).toBe(0);
  });

  it("does not check the alerts until a temporary password is changed", async () => {
    const fetchMock = fakeApi({
      user: staff("employee", { mustChangePassword: true }),
      alerts: [[missing(41)]],
    });
    openApp("/");
    await settle();
    await nextCheck();

    expect(alertChecks(fetchMock)).toBe(0);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("signs the staff member out in the app when the session has expired", async () => {
    const fetchMock = fakeApi({ alerts: [error(401, "NOT_AUTHENTICATED")] });
    openApp("/");

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    await nextCheck();
    expect(alertChecks(fetchMock)).toBe(1);
  });

  it("tries again a minute after a server error", async () => {
    fakeApi({ alerts: [error(500, "INTERNAL_ERROR"), [missing(41)]] });
    openApp("/");
    await settle();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    await nextCheck();

    expect(await findAlert()).toBeInTheDocument();
  });

  it("stops the alerts when the staff member signs out", async () => {
    const fetchMock = fakeApi({ alerts: [[missing(41)]] });
    const { user } = openApp("/");
    const dialog = await findAlert();
    await user.click(within(dialog).getByRole("button", { name: "Acknowledge" }));

    await user.click(screen.getByTitle("Sign out"));
    await screen.findByRole("button", { name: "Sign in" });
    const checks = alertChecks(fetchMock);

    await nextCheck();
    expect(alertChecks(fetchMock)).toBe(checks);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
