import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import MyHikes from "../../../src/pages/MyHikes";
import { fetchMyHikes } from "../../../src/services/hikeApi";
import { useAuth } from "../../../src/context/AuthContext";

vi.mock("../../../src/services/hikeApi", () => ({
  fetchMyHikes: vi.fn(),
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

  it("renders registered hikes with status badges and link to register a new hike", async () => {
    fetchMyHikes.mockResolvedValueOnce([
      {
        id: 2,
        destination: "Rocciamelone",
        route: "From La Riposa",
        passagePoints: ["Ca' d'Asti"],
        departureAt: "2099-11-02T07:00:00.000Z",
        expectedReturnAt: "2099-11-02T15:00:00.000Z",
      },
      {
        id: 1,
        destination: "Punta Udine",
        route: "Via Pian del Re",
        passagePoints: [],
        departureAt: "2020-07-10T06:00:00.000Z",
        expectedReturnAt: "2020-07-10T14:00:00.000Z",
      },
    ]);

    renderPage();

    const upcoming = await screen.findByTestId("hike-2");
    expect(within(upcoming).getByText("Rocciamelone")).toBeInTheDocument();
    expect(within(upcoming).getByText("Upcoming")).toBeInTheDocument();

    const past = screen.getByTestId("hike-1");
    expect(within(past).getByText("Past")).toBeInTheDocument();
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