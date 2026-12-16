import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../../src/App";
import { API_ORIGIN } from "../../../src/api/apiOrigin";

//Page + ActiveHikesSummary + ActiveHikeCard + HikeRoute + hikeFormat + hikeErrors + hikeApi.
//Only fetch and the clock are replaced. Now is 11:00 in hut time.
const API = `${API_ORIGIN}/api/v1`;
const ACTIVE_HIKES_URL = `${API}/staff/hikes/active`;
const REFRESH_INTERVAL = 60 * 1000;
const NOW = new Date("2026-11-01T10:00:00.000Z");

//In progress: expected back at 17:00
const IN_PROGRESS = {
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
};
//Missing: expected back at 08:20, 2 h 40 min ago
const MISSING = {
  id: 31,
  destination: "Rifugio Quintino Sella",
  route: "Along the ridge",
  passagePoints: [],
  departureAt: "2026-11-01T05:00:00.000Z",
  expectedReturnAt: "2026-11-01T07:20:00.000Z",
  overdue: true,
  missing: true,
  partySize: null,
  hiker: { id: 7, firstName: "Luca", lastName: "Bianchi", phone: null },
};
//Late: expected back at 10:10, 50 min ago
const LATE = {
  id: 25,
  destination: "Lago Fiorenza",
  route: "From Pian del Re",
  passagePoints: ["Pian del Re"],
  departureAt: "2026-11-01T06:30:00.000Z",
  expectedReturnAt: "2026-11-01T09:10:00.000Z",
  overdue: true,
  missing: false,
  partySize: 2,
  hiker: { id: 5, firstName: "Marta", lastName: "Rossi", phone: "3470000000" },
};
//Earliest expected return first, as the API sends them
const LIST = [MISSING, LATE, IN_PROGRESS];

const apiError = (status, error) => Response.json({ error, message: "Request failed" }, { status });

//Like the real fetch: a cancelled request fails at once with an AbortError, even if no answer came
function abortable(answer, signal) {
  if (!signal) return answer;
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException("The operation was aborted.", "AbortError"));
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener("abort", abort, { once: true });
    Promise.resolve(answer).then(resolve, reject);
  });
}

// Run the real app, routing, auth provider and API clients. Replace only HTTP.
// `activeHikes(n)` answers the n-th GET /staff/hikes/active (a Response, or a promise of one).
function fakeApi({ activeHikes }) {
  let hikesRequests = 0;
  const fetchMock = vi.fn(async (url, options = {}) => {
    const route = `${options.method ?? "GET"} ${String(url).slice(API.length)}`;
    if (route === "GET /auth/me") {
      return Response.json({ id: 12, firstName: "Ada", role: "employee", mustChangePassword: false });
    }
    if (route === "GET /staff/hikes/active") {
      hikesRequests += 1;
      return abortable(activeHikes(hikesRequests), options.signal);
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

//A response that the test sends when it wants, to keep a request pending
function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const requestsTo = (fetchMock, url) => fetchMock.mock.calls.filter(([calledUrl]) => calledUrl === url);
const advance = (ms) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const cardOf = (name) => screen.getByRole("heading", { name }).closest("li");
const hikerNames = () =>
  screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
const refreshButton = () => screen.getByRole("button", { name: "Refresh" });

beforeEach(() => {
  //Fake clock that still moves with real time, so findBy* and waitFor keep polling
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("Active hikes monitoring", () => {
  describe("list", () => {
    it("shows a loading status until the first answer arrives", async () => {
      const answer = deferred();
      fakeApi({ activeHikes: () => answer.promise });
      openApp();

      expect(await screen.findByText("Loading the active hikes…")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Refresh" })).not.toBeInTheDocument();

      answer.resolve(Response.json(LIST));
      await screen.findByRole("heading", { name: "Anna Neri" });
      expect(screen.queryByText("Loading the active hikes…")).not.toBeInTheDocument();
    });

    it("keeps the API order, earliest expected return first", async () => {
      fakeApi({ activeHikes: () => Response.json(LIST) });
      openApp();

      await screen.findByRole("heading", { name: "Anna Neri" });
      expect(hikerNames()).toEqual(["Luca Bianchi", "Marta Rossi", "Anna Neri"]);
    });

    it("shows the times of a hike in hut time and the time the list was read", async () => {
      fakeApi({ activeHikes: () => Response.json([IN_PROGRESS]) });
      openApp();

      await screen.findByRole("heading", { name: "Anna Neri" });
      const anna = within(cardOf("Anna Neri"));
      expect(anna.getByText("Departure Sun 1 Nov, 07:00")).toBeInTheDocument();
      expect(anna.getByText("Expected return Sun 1 Nov, 17:00")).toBeInTheDocument();
      expect(screen.getByText("Last updated at")).toHaveTextContent("Last updated at 11:00");
    });

    it("shows the state of each hike as decided by the server, with how late it is", async () => {
      fakeApi({ activeHikes: () => Response.json(LIST) });
      openApp();

      await screen.findByRole("heading", { name: "Anna Neri" });
      expect(within(cardOf("Luca Bianchi")).getByText("Missing · 2 h 40 min")).toBeInTheDocument();
      expect(within(cardOf("Marta Rossi")).getByText("Late · 50 min")).toBeInTheDocument();
      expect(within(cardOf("Anna Neri")).getByText("In progress")).toBeInTheDocument();
    });

    it("counts the hikes, the people out, the late and the missing ones in the summary", async () => {
      fakeApi({ activeHikes: () => Response.json(LIST) });
      openApp();

      const summary = await screen.findByRole("list", { name: "Summary" });
      expect(within(summary).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
        "3 active hikes",
        //Without a party size the hiker counts as one person
        "At least 6 people out",
        "1 late",
        "1 missing",
      ]);
    });

    it("says when the phone or the party size were not given", async () => {
      fakeApi({ activeHikes: () => Response.json([MISSING]) });
      openApp();

      await screen.findByRole("heading", { name: "Luca Bianchi" });
      const luca = within(cardOf("Luca Bianchi"));
      expect(luca.getByText("Phone not given")).toBeInTheDocument();
      expect(luca.getByText("Party size not given")).toBeInTheDocument();
      expect(luca.queryByRole("link")).not.toBeInTheDocument();
    });

    it("opens the route and the numbered passage points of a hike", async () => {
      fakeApi({ activeHikes: () => Response.json([IN_PROGRESS]) });
      const user = openApp();
      await screen.findByRole("heading", { name: "Anna Neri" });
      const details = within(cardOf("Anna Neri")).getByText("Route and passage points").closest("details");
      expect(details).not.toHaveAttribute("open");

      await user.click(within(details).getByText("Route and passage points"));

      expect(details).toHaveAttribute("open");
      expect(within(details).getByText("Via the Chiaretto lake")).toBeVisible();
      const points = within(details).getAllByRole("listitem");
      expect(points.map((point) => point.textContent)).toEqual(["1Chiaretto lake", "2Viso Mozzo"]);
    });

    it("says there are no passage points when the hike has none", async () => {
      fakeApi({ activeHikes: () => Response.json([MISSING]) });
      openApp();

      await screen.findByRole("heading", { name: "Luca Bianchi" });
      expect(within(cardOf("Luca Bianchi")).getByText("No passage points")).toBeInTheDocument();
    });

    it("shows an empty state, without summary, when no hiker is out", async () => {
      fakeApi({ activeHikes: () => Response.json([]) });
      openApp();

      expect(await screen.findByRole("heading", { name: "No active hikes" })).toBeInTheDocument();
      expect(screen.queryByRole("list", { name: "Summary" })).not.toBeInTheDocument();
      expect(refreshButton()).toBeInTheDocument();
    });
  });

  describe("manual refresh", () => {
    it("reads the list again and shows Updated, then the new read time", async () => {
      fakeApi({
        activeHikes: (n) => Response.json(n === 1 ? [IN_PROGRESS] : [LATE, IN_PROGRESS]),
      });
      const user = openApp();
      await screen.findByRole("heading", { name: "Anna Neri" });

      await user.click(refreshButton());

      expect(await screen.findByRole("heading", { name: "Marta Rossi" })).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("Updated");
      await advance(2000);
      expect(screen.getByRole("status")).toHaveTextContent("");
      expect(screen.getByText("Last updated at")).toHaveTextContent("Last updated at 11:00");
    });

    it("marks Refresh as busy and ignores more clicks while the request is pending", async () => {
      const second = deferred();
      const fetchMock = fakeApi({
        activeHikes: (n) => (n === 1 ? Response.json([IN_PROGRESS]) : second.promise),
      });
      const user = openApp();
      await screen.findByRole("heading", { name: "Anna Neri" });

      await user.click(refreshButton());
      expect(refreshButton()).toHaveAttribute("aria-disabled", "true");
      await user.click(refreshButton());
      expect(requestsTo(fetchMock, ACTIVE_HIKES_URL)).toHaveLength(2);

      second.resolve(Response.json([IN_PROGRESS]));
      await waitFor(() => expect(refreshButton()).toHaveAttribute("aria-disabled", "false"));
    });

    it("lets staff refresh again when an automatic refresh overtakes a pending manual one", async () => {
      //The manual request never gets an answer: only its cancellation can end it
      const manual = deferred();
      const fetchMock = fakeApi({
        activeHikes: (n) => {
          if (n === 1) return Response.json([IN_PROGRESS]);
          if (n === 2) return manual.promise;
          if (n === 3) return Response.json([LATE, IN_PROGRESS]);
          return Response.json([MISSING, LATE, IN_PROGRESS]);
        },
      });
      const user = openApp();
      await screen.findByRole("heading", { name: "Anna Neri" });

      await user.click(refreshButton());
      expect(refreshButton()).toHaveAttribute("aria-disabled", "true");

      await advance(REFRESH_INTERVAL);
      expect(await screen.findByRole("heading", { name: "Marta Rossi" })).toBeInTheDocument();
      await waitFor(() => expect(refreshButton()).toHaveAttribute("aria-disabled", "false"));

      await user.click(refreshButton());
      expect(await screen.findByRole("heading", { name: "Luca Bianchi" })).toBeInTheDocument();
      expect(requestsTo(fetchMock, ACTIVE_HIKES_URL)).toHaveLength(4);
      expect(screen.getByRole("status")).toHaveTextContent("Updated");
    });
  });

  describe("automatic refresh", () => {
    it("updates the state of a hike every minute without a reload", async () => {
      fakeApi({
        activeHikes: (n) =>
          Response.json([n === 1 ? IN_PROGRESS : { ...IN_PROGRESS, overdue: true }]),
      });
      openApp();
      await screen.findByText("In progress");

      await advance(REFRESH_INTERVAL);

      expect(await within(cardOf("Anna Neri")).findByText(/^Late · /)).toBeInTheDocument();
      expect(screen.getByText("Last updated at")).toHaveTextContent("Last updated at 11:01");
      //The automatic refresh is silent
      expect(screen.getByRole("status")).toHaveTextContent("");
    });

    it("ignores a slow answer that arrives after a newer one", async () => {
      const slow = deferred();
      fakeApi({
        activeHikes: (n) => {
          if (n === 1) return Response.json([IN_PROGRESS]);
          if (n === 2) return slow.promise;
          return Response.json([LATE]);
        },
      });
      const user = openApp();
      await screen.findByRole("heading", { name: "Anna Neri" });

      await advance(REFRESH_INTERVAL);
      await user.click(refreshButton());
      await screen.findByRole("heading", { name: "Marta Rossi" });
      slow.resolve(Response.json([IN_PROGRESS]));
      await advance(0);

      expect(hikerNames()).toEqual(["Marta Rossi"]);
    });

    it("stops asking for the list after leaving the page", async () => {
      const fetchMock = fakeApi({ activeHikes: () => Response.json([IN_PROGRESS]) });
      const user = openApp();
      await screen.findByRole("heading", { name: "Anna Neri" });

      await user.click(screen.getByRole("link", { name: "Back to home" }));
      await screen.findByRole("button", { name: "View active hikes" });
      await advance(3 * REFRESH_INTERVAL);

      expect(requestsTo(fetchMock, ACTIVE_HIKES_URL)).toHaveLength(1);
    });
  });

  describe("errors", () => {
    it("shows Retry after a failed first load and the list once it succeeds", async () => {
      fakeApi({
        activeHikes: (n) =>
          n === 1 ? apiError(500, "INTERNAL_ERROR") : Response.json([IN_PROGRESS]),
      });
      const user = openApp();
      const alert = await screen.findByRole("alert");
      expect(screen.queryByText("Loading the active hikes…")).not.toBeInTheDocument();

      await user.click(within(alert).getByRole("button", { name: "Retry" }));

      expect(await screen.findByRole("heading", { name: "Anna Neri" })).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("keeps the last list, marked as possibly out of date, when a refresh fails", async () => {
      fakeApi({
        activeHikes: (n) => (n === 1 ? Response.json([IN_PROGRESS]) : apiError(500, "INTERNAL_ERROR")),
      });
      openApp();
      await screen.findByRole("heading", { name: "Anna Neri" });

      await advance(REFRESH_INTERVAL);

      expect(await screen.findByRole("alert")).toHaveTextContent("The list below may be out of date.");
      expect(screen.getByRole("heading", { name: "Anna Neri" })).toBeInTheDocument();
      expect(screen.getByText("Last updated at")).toHaveTextContent("Last updated at 11:00");
    });

    it("moves the keyboard focus from Refresh to Retry when a manual refresh fails", async () => {
      fakeApi({
        activeHikes: (n) => (n === 1 ? Response.json([IN_PROGRESS]) : apiError(500, "INTERNAL_ERROR")),
      });
      const user = openApp();
      await screen.findByRole("heading", { name: "Anna Neri" });

      await user.click(refreshButton());

      const retry = await screen.findByRole("button", { name: "Retry" });
      expect(screen.queryByRole("button", { name: "Refresh" })).not.toBeInTheDocument();
      await waitFor(() => expect(retry).toHaveFocus());
    });
  });
});
