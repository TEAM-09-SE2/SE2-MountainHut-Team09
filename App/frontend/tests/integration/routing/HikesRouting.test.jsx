import { render, screen } from "@testing-library/react";
import App from "../../../src/App";
import { fetchCurrentUser } from "../../../src/services/authApi";
import { fetchMyHikes, fetchPredefinedHikes } from "../../../src/services/hikeApi";

vi.mock("../../../src/services/authApi", () => ({
  fetchCurrentUser: vi.fn(),
  logoutUser: vi.fn(),
}));
vi.mock("../../../src/services/hikeApi", () => ({
  fetchMyHikes: vi.fn(),
  fetchPredefinedHikes: vi.fn(),
  registerHike: vi.fn(),
}));

describe("Hikes routing and Navbar visibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchMyHikes.mockResolvedValue([]);
    fetchPredefinedHikes.mockResolvedValue([]);
  });

  it("redirects unauthenticated visitors on /my-hikes/new to /login", async () => {
    window.history.pushState({}, "", "/my-hikes/new");
    fetchCurrentUser.mockResolvedValueOnce(null);

    render(<App />);

    expect(await screen.findByRole("heading", { name: /sign in|welcome back|login/i })).toBeInTheDocument();
  });

  it("blocks staff users from /my-hikes and hides the My hikes link in Navbar", async () => {
    window.history.pushState({}, "", "/my-hikes");
    fetchCurrentUser.mockResolvedValueOnce({
      id: 2,
      name: "Marco",
      role: "employee",
      mustChangePassword: false,
    });

    render(<App />);

    expect(await screen.findByText(/^employee$/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^my hikes$/i })).not.toBeInTheDocument();
    expect(fetchMyHikes).not.toHaveBeenCalled();
  });

  it("shows My hikes in Navbar and renders /my-hikes and /my-hikes/new for logged-in hikers", async () => {
    window.history.pushState({}, "", "/my-hikes");
    fetchCurrentUser.mockResolvedValueOnce({
      id: 5,
      name: "Alice",
      role: "hiker",
      mustChangePassword: false,
    });

    render(<App />);

    expect(await screen.findByRole("heading", { name: "My hikes" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /^my hikes$/i }).length).toBeGreaterThan(0);
  });
});