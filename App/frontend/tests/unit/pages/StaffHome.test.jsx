import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import StaffHome from "../../../src/pages/StaffHome";
import { useAuth } from "../../../src/context/AuthContext";

vi.mock("../../../src/context/AuthContext", () => ({ useAuth: vi.fn() }));
// The navigation bar uses authentication state, which is outside this page's scope.
vi.mock("../../../src/components/common/Navbar", () => ({ default: () => null }));

//Shows where a button of the home page leads
function Destination() {
  const { pathname, search } = useLocation();
  return <p>Now on {pathname + search}</p>;
}

describe("StaffHome", () => {
  it("opens the slot capacity page directly on copying a weekly schedule", async () => {
    useAuth.mockReturnValue({ user: { firstName: "Anna", role: "employee" } });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/staff"]}>
        <Routes>
          <Route path="/staff" element={<StaffHome />} />
          <Route path="*" element={<Destination />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Copy a weekly schedule" }));

    expect(screen.getByText("Now on /staff/slots?mode=copy")).toBeInTheDocument();
  });

  it("opens the active hikes page", async () => {
    useAuth.mockReturnValue({ user: { firstName: "Anna", role: "employee" } });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/staff"]}>
        <Routes>
          <Route path="/staff" element={<StaffHome />} />
          <Route path="*" element={<Destination />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "View active hikes" }));

    expect(screen.getByText("Now on /staff/hikes")).toBeInTheDocument();
  });
});
