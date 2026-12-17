import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Navbar from "../../../src/components/common/Navbar";
import { useAuth } from "../../../src/context/AuthContext";

vi.mock("../../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));

const renderNavbar = (role) => {
  useAuth.mockReturnValue({ user: { id: 1, firstName: "Anna", role }, logout: vi.fn() });
  return render(
    <MemoryRouter>
      <Navbar />
    </MemoryRouter>,
  );
};

describe("Navbar active hikes link", () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it.each(["employee", "warden"])("links a logged-in %s to the active hikes page", (role) => {
    renderNavbar(role);

    expect(screen.getByRole("link", { name: "Active hikes" })).toHaveAttribute("href", "/staff/hikes");
  });

  it("does not show the active hikes page to a hiker", () => {
    renderNavbar("hiker");

    expect(screen.queryByRole("link", { name: "Active hikes" })).not.toBeInTheDocument();
  });

  it("links staff to the active hikes page from the phone menu too", async () => {
    const user = userEvent.setup();
    renderNavbar("employee");

    await user.click(screen.getByRole("button", { name: "Open menu" }));

    expect(screen.getAllByRole("link", { name: "Active hikes" })).toHaveLength(2);
  });
});
