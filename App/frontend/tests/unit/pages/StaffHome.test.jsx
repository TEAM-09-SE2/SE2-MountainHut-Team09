import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import StaffHome from "../../../src/pages/StaffHome";
import { useAuth } from "../../../src/context/AuthContext";
import { fetchOccupancy } from "../../../src/services/occupancyApi";

vi.mock("../../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../../src/services/occupancyApi", () => ({ fetchOccupancy: vi.fn() }));
// The navigation bar uses authentication state, which is outside this page's scope.
vi.mock("../../../src/components/common/Navbar", () => ({ default: () => null }));

const hoursFromNow = (hours) => new Date(Date.now() + hours * 3_600_000).toISOString();

const makeSlot = (overrides = {}) => ({
  id: 1,
  startAt: hoursFromNow(1),
  endAt: hoursFromNow(2),
  totalSeats: 32,
  bookedSeats: 24,
  freeSeats: 8,
  reservationCount: 5,
  tables: [],
  ...overrides,
});

// Shows where a link of the home page leads
function Destination() {
  const { pathname, search } = useLocation();
  return <p>Now on {pathname + search}</p>;
}

function renderStaffHome() {
  return render(
    <MemoryRouter initialEntries={["/staff"]}>
      <Routes>
        <Route path="/staff" element={<StaffHome />} />
        <Route path="*" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("StaffHome", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ user: { firstName: "Anna", role: "employee" } });
    fetchOccupancy.mockResolvedValue([]);
  });

  it("greets the logged-in user and hides the Employees card for employees", async () => {
    renderStaffHome();

    expect(screen.getByRole("heading", { name: "Hello, Anna" })).toBeInTheDocument();
    expect(await screen.findByText("No services today")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Employees/i })).not.toBeInTheDocument();
  });

  it("shows the Employees card to wardens and links to /staff/employees", async () => {
    useAuth.mockReturnValue({ user: { firstName: "Marco", role: "warden" } });
    const user = userEvent.setup();
    renderStaffHome();

    await screen.findByText("No services today");
    await user.click(screen.getByRole("link", { name: /Employees/i }));

    expect(screen.getByText("Now on /staff/employees")).toBeInTheDocument();
  });

  it("opens the slot capacity page directly on copying a weekly schedule", async () => {
    const user = userEvent.setup();
    renderStaffHome();

    await screen.findByText("No services today");
    await user.click(screen.getByRole("link", { name: /Copy week/i }));

    expect(screen.getByText("Now on /staff/slots?mode=copy")).toBeInTheDocument();
  });

  it("opens the active hikes page", async () => {
    const user = userEvent.setup();
    renderStaffHome();

    await screen.findByText("No services today");
    await user.click(screen.getByRole("link", { name: /Active hikes/i }));

    expect(screen.getByText("Now on /staff/hikes")).toBeInTheDocument();
  });

  it("opens the reservation and occupancy pages from the hero section", async () => {
    const user = userEvent.setup();
    const { unmount } = renderStaffHome();

    await screen.findByText("No services today");
    await user.click(screen.getByRole("link", { name: "Reserve for a hiker" }));
    expect(screen.getByText("Now on /staff/reserve")).toBeInTheDocument();

    unmount();
    renderStaffHome();
    await screen.findByText("No services today");
    await user.click(screen.getByRole("link", { name: /View occupancy/i }));
    expect(screen.getByText("Now on /staff/occupancy")).toBeInTheDocument();
  });

  it("requests today's occupancy in hut time and highlights the next upcoming service", async () => {
    fetchOccupancy.mockResolvedValue([
      makeSlot({ id: 1, startAt: hoursFromNow(-3), endAt: hoursFromNow(-2), freeSeats: 0, bookedSeats: 32 }),
      makeSlot({ id: 2, startAt: hoursFromNow(1), endAt: hoursFromNow(2), bookedSeats: 24, freeSeats: 8 }),
    ]);

    renderStaffHome();

    expect(await screen.findByText("8 seats free of 32")).toBeInTheDocument();
    expect(screen.getByText("Next service")).toBeInTheDocument();
    expect(screen.getByText("Available")).toBeInTheDocument();

    const [from, to, options] = fetchOccupancy.mock.calls[0];
    expect(from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(to).toBe(from);
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it("marks an ongoing service as Current service and Full when no seats remain", async () => {
    fetchOccupancy.mockResolvedValue([
      makeSlot({ startAt: hoursFromNow(-0.5), endAt: hoursFromNow(0.5), bookedSeats: 32, freeSeats: 0 }),
    ]);

    renderStaffHome();

    expect(await screen.findByText("No free seats left (32 total)")).toBeInTheDocument();
    expect(screen.getByText("Current service")).toBeInTheDocument();
    expect(screen.getByText("Full")).toBeInTheDocument();
  });

  it("shows Almost full when occupancy reaches 80%", async () => {
    fetchOccupancy.mockResolvedValue([
      makeSlot({ bookedSeats: 26, freeSeats: 6 }),
    ]);

    renderStaffHome();

    expect(await screen.findByText("6 seats free of 32")).toBeInTheDocument();
    expect(screen.getByText("Almost full")).toBeInTheDocument();
  });

  it("reports when all services for today have already ended", async () => {
    fetchOccupancy.mockResolvedValue([
      makeSlot({ startAt: hoursFromNow(-3), endAt: hoursFromNow(-2) }),
    ]);

    renderStaffHome();

    expect(await screen.findByText("No more services today")).toBeInTheDocument();
    expect(screen.getByText("All scheduled services for today have ended.")).toBeInTheDocument();
  });

  it("shows a fallback message if today's occupancy fails to load", async () => {
    fetchOccupancy.mockRejectedValue(new Error("Network error"));

    renderStaffHome();

    expect(
      await screen.findByText("Couldn't load today's occupancy. Open the occupancy view to retry."),
    ).toBeInTheDocument();
  });
});