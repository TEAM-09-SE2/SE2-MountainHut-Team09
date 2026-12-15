import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import StaffActiveHikes from "../../../src/pages/StaffActiveHikes";
import { fetchActiveHikes } from "../../../src/services/hikeApi";
import { fetchCurrentUser } from "../../../src/services/authApi";
import { useAuth } from "../../../src/context/AuthContext";

vi.mock("../../../src/services/hikeApi", () => ({ fetchActiveHikes: vi.fn() }));
vi.mock("../../../src/services/authApi", () => ({ fetchCurrentUser: vi.fn() }));
vi.mock("../../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
// The navigation bar and the footer are outside this page's scope.
vi.mock("../../../src/components/common/Navbar", () => ({ default: () => null }));
vi.mock("../../../src/components/common/Footer", () => ({ default: () => null }));
// The cards and the totals have their own tests: here they only show what the page gives them.
vi.mock("../../../src/components/hike/ActiveHikeCard", () => ({
  default: ({ hike, updatedAt }) => (
    <li>
      {hike.destination} read at {updatedAt.toISOString()}
    </li>
  ),
}));
vi.mock("../../../src/components/hike/ActiveHikesSummary", () => ({
  default: ({ hikes }) => <p>Summary of {hikes.length}</p>,
}));

// 11:00 in hut time (CET)
const NOW = new Date("2026-11-01T10:00:00.000Z");
const REFRESH_INTERVAL = 60 * 1000;

const hike = (id, destination) => ({
  id,
  destination,
  route: "Via the Chiaretto lake",
  passagePoints: [],
  departureAt: "2026-11-01T06:00:00.000Z",
  expectedReturnAt: "2026-11-01T16:00:00.000Z",
  overdue: false,
  missing: false,
  partySize: 2,
  hiker: { id: 4, firstName: "Anna", lastName: "Neri", phone: null },
});

const apiError = (status, code, message = "Request failed") =>
  Object.assign(new Error(message), { status, code });

const renderPage = () =>
  render(
    <MemoryRouter>
      <StaffActiveHikes />
    </MemoryRouter>,
  );

const advance = (ms) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe("StaffActiveHikes", () => {
  const setUser = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(NOW);
    // The same object on every render, as the real context gives
    const auth = { user: { id: 1, role: "employee" }, setUser };
    useAuth.mockReturnValue(auth);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const setupUser = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

  describe("first load", () => {
    it("shows a loading status while the list is requested", () => {
      fetchActiveHikes.mockReturnValueOnce(new Promise(() => {}));

      renderPage();

      expect(screen.getByRole("status")).toHaveTextContent("Loading the active hikes…");
    });

    it("shows the totals and one card per active hike", async () => {
      fetchActiveHikes.mockResolvedValueOnce([hike(1, "Monviso"), hike(2, "Rocciamelone")]);

      renderPage();

      expect(await screen.findByText("Summary of 2")).toBeInTheDocument();
      expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
        `Monviso read at ${NOW.toISOString()}`,
        `Rocciamelone read at ${NOW.toISOString()}`,
      ]);
    });

    it("shows when the list was last read, in hut time", async () => {
      fetchActiveHikes.mockResolvedValueOnce([hike(1, "Monviso")]);

      renderPage();

      expect(await screen.findByText(/Last updated at/)).toHaveTextContent("Last updated at 11:00");
    });

    it("shows the empty state when no hiker is on a hike", async () => {
      fetchActiveHikes.mockResolvedValueOnce([]);

      renderPage();

      expect(await screen.findByRole("heading", { name: "No active hikes" })).toBeInTheDocument();
      expect(screen.queryByText(/Summary of/)).not.toBeInTheDocument();
    });

    it("shows the error with a Retry button instead of the loading status", async () => {
      fetchActiveHikes.mockRejectedValueOnce(new Error("Network down"));

      renderPage();

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "We could not reach the server. Check your connection and try again.",
      );
      expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
      expect(screen.queryByText("Loading the active hikes…")).not.toBeInTheDocument();
    });

    it("loads the list again on Retry and removes the error", async () => {
      const user = setupUser();
      fetchActiveHikes
        .mockRejectedValueOnce(apiError(500, "INTERNAL_ERROR"))
        .mockResolvedValueOnce([hike(1, "Monviso")]);
      renderPage();

      await user.click(await screen.findByRole("button", { name: "Retry" }));

      expect(await screen.findByText(/^Monviso read at/)).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  describe("session and role errors", () => {
    it("clears the user on 401 without showing an error", async () => {
      fetchActiveHikes.mockRejectedValueOnce(apiError(401, "NOT_AUTHENTICATED"));

      renderPage();

      await waitFor(() => expect(setUser).toHaveBeenCalledWith(null));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("asks for a password change on PASSWORD_CHANGE_REQUIRED", async () => {
      fetchActiveHikes.mockRejectedValueOnce(apiError(403, "PASSWORD_CHANGE_REQUIRED"));

      renderPage();

      await waitFor(() => expect(setUser).toHaveBeenCalledTimes(1));
      const update = setUser.mock.calls[0][0];
      expect(update({ id: 1, role: "employee" })).toEqual({
        id: 1,
        role: "employee",
        mustChangePassword: true,
      });
    });

    it("leaves a missing user as it is on PASSWORD_CHANGE_REQUIRED", async () => {
      fetchActiveHikes.mockRejectedValueOnce(apiError(403, "PASSWORD_CHANGE_REQUIRED"));

      renderPage();

      await waitFor(() => expect(setUser).toHaveBeenCalledTimes(1));
      expect(setUser.mock.calls[0][0](null)).toBeNull();
    });

    it("stores the user's current role on 403", async () => {
      const currentUser = { id: 1, role: "hiker" };
      fetchActiveHikes.mockRejectedValueOnce(apiError(403, "FORBIDDEN_ROLE"));
      fetchCurrentUser.mockResolvedValueOnce(currentUser);

      renderPage();

      await waitFor(() => expect(setUser).toHaveBeenCalledWith(currentUser));
    });

    it("removes the hikers' data from the page on 403", async () => {
      const user = setupUser();
      fetchActiveHikes
        .mockResolvedValueOnce([hike(1, "Monviso")])
        .mockRejectedValueOnce(apiError(403, "FORBIDDEN_ROLE"));
      fetchCurrentUser.mockResolvedValueOnce({ id: 1, role: "hiker" });
      renderPage();

      await user.click(await screen.findByRole("button", { name: "Refresh" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        /^Only staff can see the active hikes\.\s*Retry$/,
      );
      expect(screen.queryByText(/^Monviso read at/)).not.toBeInTheDocument();
      expect(screen.queryByText("Summary of 1")).not.toBeInTheDocument();
    });

    it("clears the user when the role check on 403 answers 401", async () => {
      fetchActiveHikes.mockRejectedValueOnce(apiError(403, "FORBIDDEN_ROLE"));
      fetchCurrentUser.mockRejectedValueOnce(apiError(401, "NOT_AUTHENTICATED"));

      renderPage();

      await waitFor(() => expect(setUser).toHaveBeenCalledWith(null));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("shows the 403 error when the role check fails for another reason", async () => {
      fetchActiveHikes.mockRejectedValueOnce(apiError(403, "FORBIDDEN_ROLE"));
      fetchCurrentUser.mockRejectedValueOnce(apiError(500, "INTERNAL_ERROR"));

      renderPage();

      expect(await screen.findByRole("alert")).toHaveTextContent("Only staff can see the active hikes.");
      expect(setUser).not.toHaveBeenCalled();
    });
  });

  describe("automatic refresh", () => {
    it("reads the list again every minute, without the Updated notice", async () => {
      fetchActiveHikes
        .mockResolvedValueOnce([hike(1, "Monviso")])
        .mockResolvedValueOnce([hike(2, "Rocciamelone")]);
      renderPage();
      await screen.findByText(/^Monviso read at/);

      await advance(REFRESH_INTERVAL);

      expect(await screen.findByText(/^Rocciamelone read at/)).toBeInTheDocument();
      expect(screen.getByText(/Last updated at/)).toHaveTextContent("Last updated at 11:01");
      expect(screen.queryByText("Updated")).not.toBeInTheDocument();
    });

    it("keeps the last list when a refresh fails and says it may be out of date", async () => {
      fetchActiveHikes
        .mockResolvedValueOnce([hike(1, "Monviso")])
        .mockRejectedValueOnce(apiError(502, "BAD_GATEWAY"));
      renderPage();
      await screen.findByText(/^Monviso read at/);

      await advance(REFRESH_INTERVAL);

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Something went wrong on our side while loading the active hikes. The list below may be out of date.",
      );
      expect(screen.getByText(/^Monviso read at/)).toBeInTheDocument();
      expect(screen.getByText(/Last updated at/)).toHaveTextContent("Last updated at 11:00");
    });

    it("stops refreshing once the page is left", async () => {
      fetchActiveHikes.mockResolvedValue([]);
      const { unmount } = renderPage();
      await screen.findByText("No active hikes");

      unmount();
      await advance(REFRESH_INTERVAL * 3);

      expect(fetchActiveHikes).toHaveBeenCalledTimes(1);
    });
  });

  describe("manual refresh", () => {
    const renderWithList = async () => {
      fetchActiveHikes.mockResolvedValueOnce([hike(1, "Monviso")]);
      renderPage();
      return screen.findByRole("button", { name: "Refresh" });
    };

    it("marks Refresh as disabled while the list is requested", async () => {
      const user = setupUser();
      const refresh = await renderWithList();
      fetchActiveHikes.mockReturnValueOnce(new Promise(() => {}));

      await user.click(refresh);

      expect(refresh).toHaveAttribute("aria-disabled", "true");
    });

    it("ignores a click while a refresh is in progress", async () => {
      const user = setupUser();
      const refresh = await renderWithList();
      fetchActiveHikes.mockReturnValueOnce(new Promise(() => {}));

      await user.click(refresh);
      await user.click(refresh);

      expect(fetchActiveHikes).toHaveBeenCalledTimes(2);
    });

    it("announces Updated in place of the last update time", async () => {
      const user = setupUser();
      const refresh = await renderWithList();
      fetchActiveHikes.mockResolvedValueOnce([hike(1, "Monviso")]);

      await user.click(refresh);

      expect(await screen.findByText("Updated")).toBeInTheDocument();
      expect(screen.queryByText(/Last updated at/)).not.toBeInTheDocument();
      expect(refresh).toHaveAttribute("aria-disabled", "false");
    });

    it("shows the last update time again 2 seconds after Updated", async () => {
      const user = setupUser();
      const refresh = await renderWithList();
      fetchActiveHikes.mockResolvedValueOnce([hike(1, "Monviso")]);
      await user.click(refresh);
      await screen.findByText("Updated");

      await advance(2000);

      expect(screen.queryByText("Updated")).not.toBeInTheDocument();
      expect(screen.getByText(/Last updated at/)).toBeInTheDocument();
    });
  });
});
