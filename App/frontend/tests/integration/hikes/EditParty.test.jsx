import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import MyHikes from "../../../src/pages/MyHikes";
import { useAuth } from "../../../src/context/AuthContext";
import { fetchMyHikes, updateHikeParty } from "../../../src/services/hikeApi";

vi.mock("../../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../../src/services/hikeApi", () => ({
  fetchMyHikes: vi.fn(),
  updateHikeParty: vi.fn(),
}));
vi.mock("../../../src/components/common/Navbar", () => ({ default: () => null }));

const upcomingHike = (overrides = {}) => ({
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake"],
  departureAt: "2099-11-01T06:00:00.000Z",
  expectedReturnAt: "2099-11-01T16:00:00.000Z",
  createdAt: "2099-10-31T08:00:00.000Z",
  partySize: 2,
  partyMembers: [{ id: 5, firstName: "Marco", lastName: "Neri", phone: "3337654321" }],
  ...overrides,
});

const pastHike = (overrides = {}) =>
  upcomingHike({
    id: 12,
    destination: "Punta Udine",
    departureAt: "2020-07-10T06:00:00.000Z",
    expectedReturnAt: "2020-07-10T14:00:00.000Z",
    partySize: null,
    partyMembers: [],
    ...overrides,
  });

function renderMyHikes(setUser = vi.fn()) {
  useAuth.mockReturnValue({
    user: { id: 4, firstName: "Alice", lastName: "Rossi", role: "hiker", mustChangePassword: false },
    setUser,
  });

  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <MyHikes />
    </MemoryRouter>,
  );
  return { user, setUser };
}

describe("MyHikes EditParty integration (MH-23)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows party details on each hike and allows editing the party of upcoming hikes until departure", async () => {
    const initial = upcomingHike();
    const past = pastHike();
    const updated = {
      ...initial,
      partySize: 3,
      partyMembers: [
        { id: 5, firstName: "Marco", lastName: "Neri", phone: "3337654321" },
        { id: 8, firstName: "Sara", lastName: "Bianchi", phone: null },
      ],
    };

    fetchMyHikes.mockResolvedValueOnce([initial, past]);
    updateHikeParty.mockResolvedValueOnce(updated);

    const { user } = renderMyHikes();

    const upcomingCard = await screen.findByTestId("hike-18");
    const pastCard = screen.getByTestId("hike-12");

    // Upcoming hike shows party details and "Edit party" button
    expect(within(upcomingCard).getByTestId("hike-party")).toHaveTextContent("2 people");
    expect(within(upcomingCard).getByTestId("hike-party")).toHaveTextContent("Alice Rossi");
    expect(within(upcomingCard).getByTestId("hike-party")).toHaveTextContent("Marco Neri");
    expect(
      within(upcomingCard).getByRole("button", { name: "Edit the party of the hike to Monviso summit" }),
    ).toBeEnabled();

    // Past hike shows "Party size not given" and no "Edit party" button
    expect(within(pastCard).getByTestId("hike-party")).toHaveTextContent("Party size not given");
    expect(within(pastCard).queryByRole("button", { name: /edit the party/i })).toBeNull();

    // Open EditPartyDialog, increase partySize to 3, add Sara Bianchi, and save
    await user.click(
      within(upcomingCard).getByRole("button", { name: "Edit the party of the hike to Monviso summit" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Edit the party" });

    await user.click(within(dialog).getByRole("button", { name: "One person more" }));
    await user.click(within(dialog).getByRole("button", { name: /add a member\s*\(1 more\)/i }));

    const firstNames = within(dialog).getAllByLabelText("First name *");
    const lastNames = within(dialog).getAllByLabelText("Last name *");
    await user.type(firstNames[1], "Sara");
    await user.type(lastNames[1], "Bianchi");

    await user.click(within(dialog).getByRole("button", { name: "Save party" }));

    await waitFor(() =>
      expect(updateHikeParty).toHaveBeenCalledWith(18, {
        partySize: 3,
        partyMembers: [
          { firstName: "Marco", lastName: "Neri", phone: "3337654321" },
          { firstName: "Sara", lastName: "Bianchi", phone: null },
        ],
      }),
    );

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await within(upcomingCard).findByRole("status")).toHaveTextContent("Party updated.");
    expect(within(upcomingCard).getByTestId("hike-party")).toHaveTextContent("3 people");
    expect(within(upcomingCard).getByTestId("hike-party")).toHaveTextContent("Sara Bianchi");
    // Preserves itinerary fields that PUT response might omit
    expect(within(upcomingCard).getByText("Chiaretto lake")).toBeInTheDocument();
  });

  it("hides 'Edit party' automatically when the hike's departure time arrives", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-01T06:59:55.000Z"));

    fetchMyHikes.mockResolvedValueOnce([
      upcomingHike({ departureAt: "2026-11-01T07:00:00.000Z" }),
    ]);

    renderMyHikes();

    await act(async () => {
      await Promise.resolve();
    });

    const card = screen.getByTestId("hike-18");
    expect(within(card).getByRole("button", { name: /edit the party/i })).toBeInTheDocument();

    // Advance past departure + 500ms buffer
    await act(async () => {
      vi.advanceTimersByTime(6000);
    });

    expect(within(card).queryByRole("button", { name: /edit the party/i })).toBeNull();
  });

  it("reloads the hikes list when the server rejects the edit because the hike has started (422)", async () => {
    const initial = upcomingHike();
    const started = { ...initial, departureAt: "2020-11-01T06:00:00.000Z" };

    fetchMyHikes.mockResolvedValueOnce([initial]).mockResolvedValueOnce([started]);
    updateHikeParty.mockRejectedValueOnce(
      Object.assign(new Error("Departure in past"), { status: 422, code: "DEPARTURE_IN_PAST" }),
    );

    const { user } = renderMyHikes();
    const card = await screen.findByTestId("hike-18");

    await user.click(within(card).getByRole("button", { name: /edit the party/i }));
    const dialog = screen.getByRole("dialog", { name: "Edit the party" });
    await user.click(within(dialog).getByRole("button", { name: "Save party" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/already started/i);
    await waitFor(() => expect(fetchMyHikes).toHaveBeenCalledTimes(2));

    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(within(card).queryByRole("button", { name: /edit the party/i })).toBeNull();
  });

  it("hands off session expiration (401) and temporary password errors to AuthContext", async () => {
    fetchMyHikes.mockResolvedValue([upcomingHike()]);
    updateHikeParty
      .mockRejectedValueOnce(Object.assign(new Error("Unauthorized"), { status: 401 }))
      .mockRejectedValueOnce(
        Object.assign(new Error("Password change required"), {
          status: 403,
          code: "PASSWORD_CHANGE_REQUIRED",
        }),
      );

    const { user, setUser } = renderMyHikes();
    const card = await screen.findByTestId("hike-18");

    await user.click(within(card).getByRole("button", { name: /edit the party/i }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save party" }));
    await waitFor(() => expect(setUser).toHaveBeenCalledWith(null));

    await user.click(within(card).getByRole("button", { name: /edit the party/i }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save party" }));
    await waitFor(() => expect(setUser).toHaveBeenCalledTimes(2));
  });
});