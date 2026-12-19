import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../../src/App";
import { API_ORIGIN } from "../../../src/api/apiOrigin";

const DATE = "2099-06-21";
const NEXT_DATE = "2099-06-22";
const PAST_DATE = "2000-06-20";
const PAGE = `/staff/menus?date=${DATE}`;
const API = `${API_ORIGIN}/api/v1`;
const soup = "**Soup**\n- Bread\n  - *Rye*";
const slot = (id, date, hour, menu = null) => ({
  id,
  startAt: `${date}T${hour}:00:00Z`,
  endAt: `${date}T${Number(hour) + 1}:00:00Z`,
  menu,
  tables: [],
});
const slots = [
  slot(1, DATE, "10", soup),
  slot(2, DATE, "16"),
  slot(3, NEXT_DATE, "10", "Polenta"),
  slot(4, PAST_DATE, "10", "Past menu"),
];

// Run the real app, routing, auth provider and API clients. Replace only HTTP.
function fakeApi({ role = "employee", routes = {} } = {}) {
  const fetchMock = vi.fn(async (url, options = {}) => {
    const path = String(url).slice(API.length);
    const method = options.method ?? "GET";
    const route = `${method} ${path}`;
    // An override that returns nothing falls back to the default answer below
    const override = await routes[route]?.(options);
    if (override !== undefined) return override;
    if (route === "GET /auth/me") {
      return role
        ? Response.json({ id: 12, role, firstName: "Ada", mustChangePassword: false })
        : Response.json({ error: "NOT_AUTHENTICATED" }, { status: 401 });
    }
    if (route.startsWith("GET /slots?date=")) {
      const date = new URLSearchParams(path.split("?")[1]).get("date");
      return Response.json(
        slots.filter((entry) => entry.startAt.startsWith(date)).map(({ id }) => ({ id })),
      );
    }
    if (route.startsWith("GET /slots/")) {
      const id = Number(path.split("/")[2]);
      const entry = slots.find((candidate) => candidate.id === id);
      if (entry) return Response.json(entry);
    }
    if (route === "GET /staff/menus") {
      return Response.json([{ menu: soup, lastSlot: slots[0] }]);
    }
    throw new Error(`Unexpected request: ${url} (${method})`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function openApp(path = PAGE) {
  window.history.replaceState(null, "", path);
  const container = document.createElement("div");
  container.id = "root";
  document.body.append(container);
  render(<App />, { container });
  return userEvent.setup();
}

const menuEditor = () => screen.findByRole("textbox", { name: "Menu text" });
const button = (name) => screen.getByRole("button", { name });
const writes = (fetchMock) => fetchMock.mock.calls.filter(([, options]) => options.method === "PUT");
const error = (status, code) => Response.json({ error: code }, { status });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("MH-10 staff menu route and navigation", () => {
  it.each(["employee", "warden"])("opens Menus from the staff home and navbar as a %s", async (role) => {
    fakeApi({ role });
    const user = openApp("/");

    const main = await screen.findByRole("main");
    const defineMenus = within(main).getByRole("link", { name: /Menus/i });
    const navLink = screen.getByRole("link", { name: "Menus" });
    expect(navLink).toHaveAttribute("href", "/staff/menus");
    await user.click(defineMenus);
    expect(await screen.findByRole("heading", { name: "Menus", exact: true })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/staff/menus");
  });

  it.each([[null, "/login"], ["hiker", "/"]])(
    "redirects role %s away from Menus without fetching slots",
    async (role, path) => {
      const fetchMock = fakeApi({ role });
      openApp();

      await screen.findByRole("heading", {
        name: role ? /high-altitude hospitality/i : "Welcome back",
      });
      expect(window.location.pathname).toBe(path);
      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`${API}/auth/me`]);
    },
  );

  it("restores the requested slot, shows hut time and handles a day without slots", async () => {
    fakeApi();
    openApp(`${PAGE}&slot=2`);

    expect(await menuEditor()).toHaveValue("");
    expect(button(/18:00.*19:00/)).toHaveAttribute("aria-current", "true");
    expect(button(/12:00.*13:00/)).toHaveTextContent("Menu set");
    expect(screen.getByText("Menu not available yet")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Day"), { target: { value: "2099-06-23" } });
    expect(await screen.findByText(/No meal slots on/)).toBeInTheDocument();
    const daySection = screen.getByRole("region", { name: "Day and slots" });
    expect(within(daySection).getByRole("link", { name: "Time slots" })).toHaveAttribute("href", "/staff/slots");
    expect(window.location.search).toBe("?date=2099-06-23");
  });
});

describe("MH-10 menu editing with the real API client", () => {
  it("creates, updates and removes only the selected slot, leaving a reused source intact", async () => {
    const menus = new Map(slots.map(({ id, menu }) => [id, menu]));
    const fetchMock = fakeApi({
      routes: {
        "GET /slots/2": () => Response.json({ ...slots[1], menu: menus.get(2) }),
        "PUT /slots/2/menu": ({ body }) => {
          const { menu } = JSON.parse(body);
          menus.set(2, menu?.trim() || null);
          return Response.json({ slotId: 2, menu: menus.get(2) });
        },
      },
    });
    const user = openApp(`${PAGE}&slot=2`);
    const editor = await menuEditor();

    await user.click(button("Use a previous menu"));
    await user.click(await screen.findByRole("button", { name: /Use this menu/ }));
    expect(editor).toHaveValue(soup);
    expect(screen.getByText("Rye", { selector: "em" })).toBeInTheDocument();
    expect(writes(fetchMock)).toHaveLength(0);

    await user.click(button("Save menu"));
    expect(await screen.findByText(/Menu saved for/)).toBeInTheDocument();
    expect(button(/18:00.*19:00/)).toHaveTextContent("Menu set");

    fireEvent.change(editor, { target: { value: "  Soup and pie  " } });
    await user.click(button("Save menu"));
    expect(await screen.findByText(/Menu saved for/)).toBeInTheDocument();
    expect(editor).toHaveValue("Soup and pie");

    await user.click(button("Remove menu"));
    const dialog = screen.getByRole("alertdialog", { name: "Remove this menu?" });
    expect(within(dialog).getByRole("button", { name: "Keep menu" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(editor).toHaveValue("Soup and pie");
    expect(writes(fetchMock)).toHaveLength(2);

    await user.click(button("Remove menu"));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove menu" }));
    expect(await screen.findByText(/Menu removed from/)).toBeInTheDocument();
    expect(editor).toHaveValue("");
    expect(button(/18:00.*19:00/)).toHaveTextContent("No menu yet");

    await user.click(button(/12:00.*13:00/));
    expect(editor).toHaveValue(soup);
    expect(writes(fetchMock).map(([url, { body }]) => [url, JSON.parse(body)])).toEqual([
      [`${API}/slots/2/menu`, { menu: soup }],
      [`${API}/slots/2/menu`, { menu: "  Soup and pie  " }],
      [`${API}/slots/2/menu`, { menu: null }],
    ]);
  });

  it("asks before replacing dirty text with a previous menu and before discarding it", async () => {
    const fetchMock = fakeApi();
    const user = openApp(`${PAGE}&slot=2`);
    const editor = await menuEditor();
    fireEvent.change(editor, { target: { value: "Draft stew" } });

    await user.click(button("Use a previous menu"));
    await user.click(await screen.findByRole("button", { name: /Use this menu/ }));
    expect(button("Keep my text")).toHaveFocus();
    await user.click(button("Keep my text"));
    expect(editor).toHaveValue("Draft stew");

    await user.click(button(/Use this menu/));
    await user.click(button("Replace text"));
    expect(editor).toHaveValue(soup);

    await user.click(button("Discard changes"));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Discard changes" }));
    expect(editor).toHaveValue("");
    expect(writes(fetchMock)).toHaveLength(0);
  });

  it("guards dirty drafts when switching slots, using an app link, or reloading", async () => {
    fakeApi();
    const user = openApp(`${PAGE}&slot=1`);
    const editor = await menuEditor();
    fireEvent.change(editor, { target: { value: "Draft stew" } });

    const unload = new Event("beforeunload", { cancelable: true });
    expect(window.dispatchEvent(unload)).toBe(false);

    await user.click(screen.getByRole("link", { name: "Back to home" }));
    expect(screen.getByRole("alertdialog", { name: "Leave without saving?" })).toBeInTheDocument();
    await user.click(button("Keep editing"));
    expect(editor).toHaveValue("Draft stew");

    await user.click(button(/18:00.*19:00/));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Discard changes" }));
    expect(window.location.search).toBe(`?date=${DATE}&slot=2`);
    expect(editor).toHaveValue("");
    expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
  });

  it("allows a menu at the Unicode limit and disables saving above it", async () => {
    const fetchMock = fakeApi();
    openApp();
    const editor = await menuEditor();

    fireEvent.change(editor, { target: { value: `  ${"🍲".repeat(5000)}  ` } });
    expect(button("Save menu")).toBeEnabled();
    fireEvent.change(editor, { target: { value: "🍲".repeat(5001) } });
    expect(button("Save menu")).toBeDisabled();
    expect(editor).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(/at most 5,000 characters/);
    expect(writes(fetchMock)).toHaveLength(0);
  });

  it("displays a past menu without write controls", async () => {
    fakeApi();
    openApp(`/staff/menus?date=${PAST_DATE}`);

    expect(await screen.findByText("Past menu")).toBeInTheDocument();
    expect(screen.getByText(/can no longer be changed/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Menu text" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save|remove|use a previous menu/i })).not.toBeInTheDocument();
  });

  it("locks an open slot when it starts and keeps the unsaved text available to copy", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${DATE}T09:59:59Z`));
    const fetchMock = fakeApi();
    await act(async () => {
      openApp();
    });
    const editor = screen.getByRole("textbox", { name: "Menu text" });
    fireEvent.change(editor, { target: { value: "Draft stew" } });
    expect(button("Save menu")).toBeEnabled();

    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(screen.getByRole("alert")).toHaveTextContent(/Your changes were not saved/i);
    expect(editor).toHaveAttribute("readonly");
    expect(editor).toHaveValue("Draft stew");
    expect(screen.queryByRole("button", { name: "Save menu" })).not.toBeInTheDocument();
    expect(writes(fetchMock)).toHaveLength(0);
  });

  it.each([
    [400, "VALIDATION_ERROR", /menu was not saved: it is longer than 5,000 characters/],
    [401, "NOT_AUTHENTICATED", /session has expired/],
    [403, "FORBIDDEN", /Only employees and the warden can manage menus/],
    [422, "SLOT_STARTED", /changes were not saved/],
    [500, "SERVER_ERROR", /something went wrong/i],
  ])("preserves the draft when a write returns %i", async (status, code, message) => {
    fakeApi({ routes: { "PUT /slots/1/menu": () => error(status, code) } });
    const user = openApp();
    const editor = await menuEditor();
    fireEvent.change(editor, { target: { value: "Draft stew" } });

    await user.click(button("Save menu"));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(editor).toHaveValue("Draft stew");
    if (status === 401) expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    if (status === 422) expect(editor).toHaveAttribute("readonly");
    if ([400, 403, 500].includes(status)) expect(button("Save menu")).toBeEnabled();
    if (status !== 500) expect(screen.queryByRole("button", { name: /Retry|Reload day/ })).not.toBeInTheDocument();
  });

  it("offers Reload day when the slot was deleted, then shows the current slots", async () => {
    const dayLists = [[{ id: 1 }, { id: 2 }], [{ id: 2 }]];
    const fetchMock = fakeApi({
      routes: {
        [`GET /slots?date=${DATE}`]: () => Response.json(dayLists.shift()),
        "PUT /slots/1/menu": () => error(404, "SLOT_NOT_FOUND"),
      },
    });
    const user = openApp();
    const editor = await menuEditor();
    fireEvent.change(editor, { target: { value: "Draft stew" } });

    await user.click(button("Save menu"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /slot no longer exists, so the menu was not saved/,
    );
    expect(editor).toHaveValue("Draft stew");

    // The draft is still unsaved: reloading asks before discarding it
    await user.click(button("Reload day"));
    await user.click(
      within(screen.getByRole("alertdialog", { name: "Leave without saving?" }))
        .getByRole("button", { name: "Discard changes" }),
    );

    expect(await screen.findByRole("button", { name: /18:00.*19:00/ })).toHaveAttribute("aria-current", "true");
    expect(screen.queryByRole("button", { name: /12:00.*13:00/ })).not.toBeInTheDocument();
    expect(await menuEditor()).toHaveValue("");
    expect(window.location.search).toBe(`?date=${DATE}&slot=2`);
    expect(writes(fetchMock)).toHaveLength(1);
  });

  it("keeps the saved menu when removing it fails", async () => {
    const fetchMock = fakeApi({ routes: { "PUT /slots/1/menu": () => error(500, "SERVER_ERROR") } });
    const user = openApp(`${PAGE}&slot=1`);
    const editor = await menuEditor();

    await user.click(button("Remove menu"));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove menu" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Something went wrong on our side, so the menu was not saved/,
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.queryByText(/Menu removed from/)).not.toBeInTheDocument();
    expect(editor).toHaveValue(soup);
    expect(button(/12:00.*13:00/)).toHaveTextContent("Menu set");
    expect(button("Remove menu")).toBeEnabled();
    expect(writes(fetchMock).map(([, { body }]) => JSON.parse(body))).toEqual([{ menu: null }]);
  });

  it.each([
    ["the slot list", `GET /slots?date=${DATE}`],
    ["one slot's menu", "GET /slots/2"],
  ])("retries the day after %s fails to load", async (_, route) => {
    let failed = false;
    const fetchMock = fakeApi({
      routes: {
        [route]: () => {
          if (failed) return undefined;
          failed = true;
          throw new TypeError("Network unavailable");
        },
      },
    });
    const user = openApp(`${PAGE}&slot=2`);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/could not reach the server/);
    expect(screen.queryByRole("textbox", { name: "Menu text" })).not.toBeInTheDocument();

    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    // Retry keeps the slot asked in the URL
    expect(await menuEditor()).toHaveValue("");
    expect(button(/18:00.*19:00/)).toHaveAttribute("aria-current", "true");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith(route.split(" ")[1]))).toHaveLength(2);
  });

  it.each([
    [401, "NOT_AUTHENTICATED", /session has expired\. Log in again/],
    [403, "FORBIDDEN", /Only employees and the warden can manage menus/],
  ])("shows a day load that returns %i without a Retry button", async (status, code, message) => {
    fakeApi({ routes: { [`GET /slots?date=${DATE}`]: () => error(status, code) } });
    openApp();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(message);
    expect(within(alert).queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    expect(within(alert).queryAllByRole("link", { name: "Log in" })).toHaveLength(status === 401 ? 1 : 0);
    expect(screen.queryByRole("textbox", { name: "Menu text" })).not.toBeInTheDocument();
  });

  it("retries a failed load of previous menus", async () => {
    const history = vi.fn()
      .mockRejectedValueOnce(new TypeError("Network unavailable"))
      .mockResolvedValueOnce(Response.json([]));
    fakeApi({ routes: { "GET /staff/menus": history } });
    const user = openApp();
    await menuEditor();

    await user.click(button("Use a previous menu"));
    const dialog = screen.getByRole("dialog", { name: "Use a previous menu" });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/could not reach the server/);
    await user.click(within(dialog).getByRole("button", { name: "Retry" }));
    expect(await within(dialog).findByText("No menus written yet")).toBeInTheDocument();
    expect(history).toHaveBeenCalledTimes(2);
  });

  it("defers a date change until the save finishes and loads the new slot's menu", async () => {
    let finishSave;
    const pendingSave = new Promise((resolve) => { finishSave = resolve; });
    const fetchMock = fakeApi({ routes: { "PUT /slots/1/menu": () => pendingSave } });
    openApp();
    const editor = await menuEditor();
    vi.useFakeTimers();

    fireEvent.change(editor, { target: { value: "Draft stew" } });
    fireEvent.change(screen.getByLabelText("Day"), { target: { value: NEXT_DATE } });
    fireEvent.click(button("Save menu"));
    expect(writes(fetchMock)).toHaveLength(1);

    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("slot")).toBe("1");
    expect(fetchMock).not.toHaveBeenCalledWith(`${API}/slots?date=${NEXT_DATE}`, expect.anything());

    await act(async () => finishSave(Response.json({ slotId: 1, menu: "Draft stew" })));
    await act(() => vi.advanceTimersByTimeAsync(600));

    expect(new URLSearchParams(window.location.search).get("slot")).toBe("3");
    expect(screen.getByRole("textbox", { name: "Menu text" })).toHaveValue("Polenta");
  });
});
