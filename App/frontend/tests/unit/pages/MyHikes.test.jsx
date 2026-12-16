import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import MyHikes from "../../../src/pages/MyHikes";
import { completeHike, fetchMyHikes } from "../../../src/services/hikeApi";
import { useAuth } from "../../../src/context/AuthContext";

vi.mock("../../../src/services/hikeApi", () => ({
  fetchMyHikes: vi.fn(),
  completeHike: vi.fn(),
}));
vi.mock("../../../src/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));
vi.mock("../../../src/components/common/Navbar", () => ({ default: () => null }));

const renderPage = () =>
  render(
    <MemoryRouter>
      <MyHikes />
    </MemoryRouter>,
  );

describe("MyHikes", () => {
  const setUser = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    useAuth.mockReturnValue({ user: { id: 1, role: "hiker" }, setUser });
  });

  it("renders registered hikes with planned, in_progress, completed and cancelled badges", async () => {
    fetchMyHikes.mockResolvedValueOnce([
      {
        id: 4,
        destination: "Rocciamelone",
        route: "From La Riposa",
        passagePoints: ["Ca' d'Asti"],
        departureAt: "2099-11-02T07:00:00.000Z",
        expectedReturnAt: "2099-11-02T15:00:00.000Z",
        completedAt: null,
        status: "planned",
        overdue: false,
      },
      {
        id: 3,
        destination: "Monviso",
        route: "Via Chiaretto",
        passagePoints: [],
        departureAt: "2026-11-01T06:00:00.000Z",
        expectedReturnAt: "2026-11-01T16:00:00.000Z",
        completedAt: null,
        status: "in_progress",
        overdue: false,
      },
      {
        id: 2,
        destination: "Punta Udine",
        route: "Via Pian del Re",
        passagePoints: [],
        departureAt: "2020-07-10T06:00:00.000Z",
        expectedReturnAt: "2020-07-10T14:00:00.000Z",
        completedAt: "2020-07-10T13:45:00.000Z",
        status: "completed",
        overdue: false,
      },
      {
        id: 1,
        destination: "Monte Thabor",
        route: "From Valle Stretta",
        passagePoints: [],
        departureAt: "2020-06-05T07:00:00.000Z",
        expectedReturnAt: "2020-06-05T15:00:00.000Z",
        completedAt: "2020-06-04T19:00:00.000Z",
        status: "cancelled",
        overdue: false,
      },
    ]);

    renderPage();

    const plannedCard = await screen.findByTestId("hike-4");
    expect(within(plannedCard).getByText("Rocciamelone")).toBeInTheDocument();
    expect(within(plannedCard).getByText("Planned")).toBeInTheDocument();
    expect(within(plannedCard).getByRole("button", { name: /Cancel hike/i })).toBeInTheDocument();

    const inProgressCard = screen.getByTestId("hike-3");
    expect(within(inProgressCard).getByText("In progress")).toBeInTheDocument();
    expect(
      within(inProgressCard).getByRole("button", { name: /Mark as completed/i }),
    ).toBeInTheDocument();

    const completedCard = screen.getByTestId("hike-2");
    expect(within(completedCard).getByText("Completed")).toBeInTheDocument();
    expect(within(completedCard).getByText(/Completed on/i)).toBeInTheDocument();
    expect(within(completedCard).queryByRole("button")).not.toBeInTheDocument();

    const cancelledCard = screen.getByTestId("hike-1");
    expect(within(cancelledCard).getByText("Cancelled")).toBeInTheDocument();
    expect(within(cancelledCard).getByText(/Cancelled on/i)).toBeInTheDocument();
    expect(within(cancelledCard).queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows an overdue reminder when the server marks an in-progress hike as overdue", async () => {
    fetchMyHikes.mockResolvedValueOnce([
      {
        id: 10,
        destination: "Gran Paradiso",
        route: "From Pont",
        passagePoints: [],
        departureAt: "2026-11-01T05:00:00.000Z",
        expectedReturnAt: "2026-11-01T13:00:00.000Z",
        completedAt: null,
        status: "in_progress",
        overdue: true,
      },
    ]);

    renderPage();

    const card = await screen.findByTestId("hike-10");
    expect(within(card).getByText(/past its expected return time/i)).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: /Mark as completed/i })).toBeInTheDocument();
  });

  it("asks for confirmation and marks an in-progress hike as completed", async () => {
    const user = userEvent.setup();
    const initialHike = {
      id: 18,
      destination: "Monviso summit",
      route: "Via Chiaretto",
      passagePoints: [],
      departureAt: "2026-11-01T06:00:00.000Z",
      expectedReturnAt: "2026-11-01T16:00:00.000Z",
      completedAt: null,
      status: "in_progress",
      overdue: true,
    };
    const updatedHike = {
      ...initialHike,
      completedAt: "2026-11-01T16:20:00.000Z",
      status: "completed",
      overdue: false,
    };

    fetchMyHikes.mockResolvedValueOnce([initialHike]);
    completeHike.mockResolvedValueOnce(updatedHike);

    renderPage();

    const card = await screen.findByTestId("hike-18");
    await user.click(within(card).getByRole("button", { name: /Mark as completed/i }));

    // Dismissing the confirmation dialog does not call the API
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText(/Mark hike as completed\?/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/cannot be undone/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: /^Not yet$/i }));
    expect(completeHike).not.toHaveBeenCalled();

    // Confirming calls completeHike and updates the card in the list
    await user.click(within(card).getByRole("button", { name: /Mark as completed/i }));
    const confirmDialog = screen.getByRole("alertdialog");
    await user.click(within(confirmDialog).getByRole("button", { name: /Mark as completed/i }));

    await waitFor(() => expect(completeHike).toHaveBeenCalledWith(18));
    expect(within(card).getByText("Completed")).toBeInTheDocument();
    expect(within(card).getByText("Hike marked as safely completed.")).toBeInTheDocument();
    expect(within(card).queryByText(/past its expected return time/i)).not.toBeInTheDocument();
    expect(
      within(card).queryByRole("button", { name: /Mark as completed/i }),
    ).not.toBeInTheDocument();
  });

  it("clearly explains cancellation when confirming a planned hike before departure", async () => {
    const user = userEvent.setup();
    const plannedHike = {
      id: 22,
      destination: "Rifugio Quintino Sella",
      route: "From Pian del Re",
      passagePoints: [],
      departureAt: "2099-11-02T07:00:00.000Z",
      expectedReturnAt: "2099-11-02T15:00:00.000Z",
      completedAt: null,
      status: "planned",
      overdue: false,
    };
    const cancelledHike = {
      ...plannedHike,
      completedAt: "2099-11-01T18:00:00.000Z",
      status: "cancelled",
    };

    fetchMyHikes.mockResolvedValueOnce([plannedHike]);
    completeHike.mockResolvedValueOnce(cancelledHike);

    renderPage();

    const card = await screen.findByTestId("hike-22");
    await user.click(within(card).getByRole("button", { name: /Cancel hike/i }));

    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText(/Cancel planned hike\?/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/has not started yet.*cancel it/i)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /^Keep hike$/i })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /Cancel hike/i }));

    await waitFor(() => expect(completeHike).toHaveBeenCalledWith(22));
    expect(within(card).getByText("Cancelled")).toBeInTheDocument();
    expect(within(card).getByText("Planned hike cancelled.")).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: /Cancel hike/i })).not.toBeInTheDocument();
  });

  it("shows an error on the card and refreshes the list on 409 conflict", async () => {
    const user = userEvent.setup();
    const hike = {
      id: 30,
      destination: "Colle del Lys",
      route: "From Viù",
      passagePoints: [],
      departureAt: "2026-11-01T06:00:00.000Z",
      expectedReturnAt: "2026-11-01T16:00:00.000Z",
      completedAt: null,
      status: "in_progress",
      overdue: false,
    };
    const conflictErr = Object.assign(new Error("Already completed"), {
      status: 409,
      code: "HIKE_ALREADY_COMPLETED",
    });

    fetchMyHikes
      .mockResolvedValueOnce([hike])
      .mockResolvedValueOnce([{ ...hike, status: "completed", completedAt: "2026-11-01T15:00:00.000Z" }]);
    completeHike.mockRejectedValueOnce(conflictErr);

    renderPage();

    const card = await screen.findByTestId("hike-30");
    await user.click(within(card).getByRole("button", { name: /Mark as completed/i }));
    const dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: /Mark as completed/i }));

    expect(
      await within(card).findByText(/already been marked as completed or cancelled/i),
    ).toBeInTheDocument();
    await waitFor(() => expect(fetchMyHikes).toHaveBeenCalledTimes(2));
  });

  it("clears session on 401 when completing a hike", async () => {
    const user = userEvent.setup();
    const hike = {
      id: 31,
      destination: "Monte Musinè",
      route: "From Caselette",
      passagePoints: [],
      departureAt: "2026-11-01T06:00:00.000Z",
      expectedReturnAt: "2026-11-01T12:00:00.000Z",
      completedAt: null,
      status: "in_progress",
      overdue: false,
    };
    const authErr = Object.assign(new Error("Unauthorized"), { status: 401 });

    fetchMyHikes.mockResolvedValueOnce([hike]);
    completeHike.mockRejectedValueOnce(authErr);

    renderPage();

    const card = await screen.findByTestId("hike-31");
    await user.click(within(card).getByRole("button", { name: /Mark as completed/i }));
    const dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: /Mark as completed/i }));

    await waitFor(() => expect(setUser).toHaveBeenCalledWith(null));
  });

  it("shows empty state and error state with retry", async () => {
    const user = userEvent.setup();
    fetchMyHikes.mockResolvedValueOnce([]);
    const { unmount } = renderPage();

    expect(await screen.findByText("No registered hikes")).toBeInTheDocument();
    unmount();

    fetchMyHikes.mockRejectedValueOnce(new Error("Network down")).mockResolvedValueOnce([]);
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the server/i);
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(await screen.findByText("No registered hikes")).toBeInTheDocument();
  });

  it("clears user session on 401 without showing a false success", async () => {
    const err = Object.assign(new Error("Unauthorized"), { status: 401 });
    fetchMyHikes.mockRejectedValueOnce(err);

    renderPage();

    await waitFor(() => expect(setUser).toHaveBeenCalledWith(null));
  });
});