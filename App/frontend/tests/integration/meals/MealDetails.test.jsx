import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../../src/App";
import { API_ORIGIN } from "../../../src/api/apiOrigin";
import { todayAtHut } from "../../../src/utils/bookingFormat";

const API = `${API_ORIGIN}/api/v1`;
const DATE = "2099-06-21";
const NEXT_DATE = "2099-06-22";
const PAGE = `/meals?date=${DATE}`;
const LUNCH_MENU = "**Sunny Lunch**\n- Barley soup\n  - *vegetarian option*\n- Blueberry tart";

const slot = (id, date, startHour, endHour, extra = {}) => ({
  id,
  startAt: `${date}T${startHour}:00:00.000Z`,
  endAt: `${date}T${endHour}:00:00.000Z`,
  totalSeats: 24,
  freeSeats: 11,
  bookable: true,
  menu: null,
  ...extra,
});

const users = {
  hiker: { id: 4, role: "hiker", firstName: "Anna", email: "anna@example.com", mustChangePassword: false },
};

function slotsByDate() {
  return {
    [todayAtHut()]: [slot(1, todayAtHut(), "17", "18", { menu: "**Today's dinner**\n- Polenta" })],
    [DATE]: [
      slot(5, DATE, "17", "19", { freeSeats: 0 }),
      slot(3, DATE, "10", "11", { menu: LUNCH_MENU }),
    ],
    [NEXT_DATE]: [slot(9, NEXT_DATE, "16", "17", { menu: "Soup of the day" })],
  };
}

// Run the real app, routing, auth provider and API clients. Replace only HTTP.
function fakeApi({ user = null, routes = {} } = {}) {
  let current = user;
  const days = slotsByDate();
  const fetchMock = vi.fn(async (url, options = {}) => {
    const path = String(url).slice(API.length);
    const route = `${options.method ?? "GET"} ${path.split("?")[0]}`;
    if (routes[route]) return routes[route](path, options);
    if (route === "GET /auth/me") {
      return current
        ? Response.json(current)
        : Response.json({ error: "NOT_AUTHENTICATED" }, { status: 401 });
    }
    if (route === "POST /auth/login") {
      current = users.hiker;
      return Response.json(current);
    }
    if (route === "GET /slots") {
      const date = new URLSearchParams(path.split("?")[1]).get("date");
      return Response.json(days[date] ?? []);
    }
    throw new Error(`Unexpected request: ${route}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function openApp(path = PAGE) {
  window.history.replaceState(null, "", path);
  render(<App />);
  return userEvent.setup();
}

function availabilityFor(slotId) {
  return (path) => {
    const query = new URLSearchParams(path.split("?")[1]);
    const chosen = slotsByDate()[query.get("date")].find((entry) => entry.id === slotId);
    return Response.json({
      available: true,
      date: query.get("date"),
      time: query.get("time"),
      partySize: Number(query.get("partySize")),
      freeSeats: chosen.freeSeats,
      slot: { id: chosen.id, startAt: chosen.startAt, endAt: chosen.endAt },
      allocation: [{ tableNumber: 1, seats: Number(query.get("partySize")) }],
    });
  };
}

async function checkAvailabilityFor(user, people) {
  const field = await screen.findByLabelText("People");
  await user.clear(field);
  await user.type(field, people);
  await user.click(screen.getByRole("button", { name: "Check availability" }));
}

const slotRequests = (fetchMock) =>
  fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith(`${API}/slots?`));
const pageHeading = () => screen.findByRole("heading", { level: 1, name: "Meal times & menus" });

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("MH-11 meals page navigation", () => {
  it("lets a visitor open today's meals and menus from the home page", async () => {
    const fetchMock = fakeApi();
    const user = openApp("/");

    await user.click(await screen.findByRole("button", { name: "Meals & menus" }));

    expect(await pageHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe("/meals");
    const [card] = await screen.findAllByRole("article");
    expect(within(card).getByText("Today's dinner", { selector: "strong" })).toBeInTheDocument();
    expect(within(card).getByRole("listitem")).toHaveTextContent("Polenta");
    expect(slotRequests(fetchMock)).toEqual([`${API}/slots?date=${todayAtHut()}`]);
    expect(fetchMock).toHaveBeenCalledWith(`${API}/slots?date=${todayAtHut()}`, {
      method: "GET",
      credentials: "include",
    });
  });

  it.each([
    { who: "a visitor", account: null },
    { who: "a hiker", account: users.hiker },
  ])("shows the Meals & menus link in the navbar to $who", async ({ account }) => {
    fakeApi({ user: account });
    const user = openApp("/availability");

    await user.click(await screen.findByRole("link", { name: "Meals & menus" }));

    expect(await pageHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe("/meals");
  });

  it("still sends unknown addresses to the home page", async () => {
    fakeApi();
    openApp("/no-such-page");

    expect(await screen.findByRole("button", { name: "Meals & menus" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
  });
});

describe("MH-11 meals page with the slot API", () => {
  it("shows each slot of the chosen day with its own menu from the public slot list", async () => {
    const fetchMock = fakeApi();
    openApp();

    const [lunch, dinner] = await screen.findAllByRole("article");
    expect(lunch).toHaveTextContent("12:00 – 13:00");
    expect(lunch).toHaveTextContent("11 of 24 seats free");
    expect(within(lunch).getByText("Sunny Lunch", { selector: "strong" })).toBeInTheDocument();
    expect(within(lunch).getByText("vegetarian option", { selector: "em" })).toBeInTheDocument();
    expect(dinner).toHaveTextContent("19:00 – 21:00");
    expect(dinner).toHaveTextContent("Full");
    expect(dinner).toHaveTextContent("Menu not available yet");
    expect(dinner).not.toHaveTextContent("Barley soup");
    expect(slotRequests(fetchMock)).toEqual([`${API}/slots?date=${DATE}`]);
  });

  it("loads another day from the API and keeps it in the address bar", async () => {
    const fetchMock = fakeApi();
    openApp();
    await screen.findAllByRole("article");

    fireEvent.change(screen.getByLabelText("Select date"), { target: { value: NEXT_DATE } });

    expect(await screen.findByText("Soup of the day")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(window.location.search).toBe(`?date=${NEXT_DATE}`);
    expect(slotRequests(fetchMock)).toEqual([
      `${API}/slots?date=${DATE}`,
      `${API}/slots?date=${NEXT_DATE}`,
    ]);
  });

  it("shows the message of a rejected request and recovers on retry", async () => {
    let failures = 0;
    fakeApi({
      routes: {
        "GET /slots": () => {
          failures += 1;
          return failures === 1
            ? Response.json(
                { error: "INVALID_DATE", message: "date is required, format YYYY-MM-DD." },
                { status: 400 },
              )
            : Response.json([slot(3, DATE, "10", "11", { menu: LUNCH_MENU })]);
        },
      },
    });
    const user = openApp();

    expect(await screen.findByRole("alert")).toHaveTextContent("date is required, format YYYY-MM-DD.");
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Sunny Lunch")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a generic message when the server fails without details", async () => {
    fakeApi({ routes: { "GET /slots": () => new Response(null, { status: 500 }) } });
    openApp();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("An unexpected error occurred.");
    expect(screen.queryByText("No meal slots scheduled for this date")).not.toBeInTheDocument();
  });
});

describe("MH-11 meals page to availability and booking", () => {
  it("opens the availability check with the slot's day and time filled in", async () => {
    const fetchMock = fakeApi();
    const user = openApp();
    const [lunch] = await screen.findAllByRole("article");

    await user.click(within(lunch).getByRole("link", { name: "Check availability & book" }));

    expect(await screen.findByLabelText("Date")).toHaveValue(DATE);
    expect(screen.getByLabelText("Time")).toHaveValue("12:00");
    expect(screen.getByLabelText("People")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/availability");
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/availability"))).toBe(false);
  });

  it("lets a hiker book a slot after choosing the party size in the availability check", async () => {
    const fetchMock = fakeApi({ user: users.hiker, routes: { "GET /availability": availabilityFor(3) } });
    const user = openApp();
    const [lunch] = await screen.findAllByRole("article");

    await user.click(within(lunch).getByRole("link", { name: "Check availability & book" }));
    await checkAvailabilityFor(user, "4");
    await user.click(await screen.findByRole("button", { name: /Book this slot/ }));

    expect(await screen.findByRole("heading", { name: /Assignment\s+Verification/ })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/book-table");
    expect(screen.getByText("4 guests")).toBeInTheDocument();
    expect(screen.getByText(DATE)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      `${API}/availability?date=${DATE}&time=12%3A00&partySize=4`,
      { method: "GET" },
    );
  });

  it("brings a visitor back to the checked slot after logging in to book", async () => {
    fakeApi({ routes: { "GET /availability": availabilityFor(3) } });
    const user = openApp();
    const [lunch] = await screen.findAllByRole("article");

    await user.click(within(lunch).getByRole("link", { name: "Check availability & book" }));
    await checkAvailabilityFor(user, "3");
    await user.click(await screen.findByRole("button", { name: /Log in to book/ }));
    await user.type(await screen.findByLabelText("Email"), "anna@example.com");
    await user.type(screen.getByLabelText("Password"), "Secret123!");
    await user.click(screen.getByRole("button", { name: /Sign in/ }));

    expect(await screen.findByRole("button", { name: /Book this slot/ })).toBeInTheDocument();
    expect(`${window.location.pathname}${window.location.search}`).toBe(
      `/availability?date=${DATE}&time=12%3A00&partySize=3`,
    );
  });
});
