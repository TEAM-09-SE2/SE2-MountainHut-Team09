import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import HikeAlerts from "../../../src/components/alerts/HikeAlerts";
import useHikeAlerts from "../../../src/hooks/useHikeAlerts";

vi.mock("../../../src/hooks/useHikeAlerts", () => ({ default: vi.fn() }));

const alert = (id, firstName) => ({
  id,
  kind: "missing",
  hoursLate: 2,
  createdAt: "2026-12-15T17:40:00.000Z",
  hike: {
    id: id + 100,
    destination: "Monviso summit",
    route: "Via the Chiaretto lake",
    passagePoints: [],
    departureAt: "2026-12-15T06:00:00.000Z",
    expectedReturnAt: "2026-12-15T14:40:00.000Z",
    partySize: null,
    hiker: { firstName, lastName: "Rossi", phone: null },
  },
});

const renderAlerts = () =>
  render(
    <MemoryRouter>
      <HikeAlerts />
    </MemoryRouter>,
  );

describe("HikeAlerts (MH-24)", () => {
  const acknowledge = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("shows nothing when there is no alert", () => {
    useHikeAlerts.mockReturnValue({ alert: null, position: 0, total: 0, acknowledge });

    renderAlerts();

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("shows the current alert with its position", () => {
    useHikeAlerts.mockReturnValue({ alert: alert(1, "Ada"), position: 1, total: 2, acknowledge });

    renderAlerts();

    expect(screen.getByRole("alertdialog")).toHaveAccessibleName("Ada Rossi has not come back");
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
  });

  it("acknowledges through the hook", async () => {
    const user = userEvent.setup();
    useHikeAlerts.mockReturnValue({ alert: alert(1, "Ada"), position: 1, total: 1, acknowledge });

    renderAlerts();
    await user.click(screen.getByRole("button", { name: "Acknowledge" }));

    expect(acknowledge).toHaveBeenCalledTimes(1);
  });

  it("gives the focus to the title of the next alert", () => {
    useHikeAlerts.mockReturnValue({ alert: alert(1, "Ada"), position: 1, total: 2, acknowledge });
    const { rerender } = renderAlerts();

    useHikeAlerts.mockReturnValue({ alert: alert(2, "Bruno"), position: 2, total: 2, acknowledge });
    rerender(
      <MemoryRouter>
        <HikeAlerts />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Bruno Rossi has not come back" })).toHaveFocus();
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
  });
});
