import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import HikeAlertDialog from "../../../src/components/alerts/HikeAlertDialog";

//"Today" at the hut, so the alert time is shown without its date
const NOW = new Date("2026-12-15T18:00:00.000Z");

const hike = (overrides) => ({
  id: 18,
  destination: "Monviso summit",
  route: "Via the Chiaretto lake",
  passagePoints: ["Chiaretto lake", "Viso Mozzo"],
  departureAt: "2026-12-15T06:00:00.000Z",
  expectedReturnAt: "2026-12-15T14:40:00.000Z",
  partySize: 3,
  hiker: { firstName: "Ada", lastName: "Rossi", phone: "3331234567" },
  ...overrides,
});

const missingAlert = ({ hikeOverrides, ...overrides } = {}) => ({
  id: 41,
  kind: "missing",
  hoursLate: 3,
  createdAt: "2026-12-15T17:40:00.000Z",
  hike: hike(hikeOverrides),
  ...overrides,
});

const returnedAlert = () => ({
  id: 42,
  kind: "returned",
  hoursLate: null,
  createdAt: "2026-12-15T17:55:00.000Z",
  hike: hike({ completedAt: "2026-12-15T17:50:00.000Z" }),
});

function renderDialog(alert, { position = 1, total = 1, onAcknowledge = vi.fn() } = {}) {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={["/staff"]}>
      <Routes>
        <Route path="/staff" element={<p>Staff home</p>} />
        <Route path="/staff/hikes" element={<p>Active hikes page</p>} />
      </Routes>
      <HikeAlertDialog
        alert={alert}
        position={position}
        total={total}
        onAcknowledge={onAcknowledge}
      />
    </MemoryRouter>,
  );
  return { user, onAcknowledge, dialog: screen.getByRole("alertdialog") };
}

//The area around the panel: a click there is a click outside the dialog
const outside = (dialog) => dialog.parentElement;

beforeEach(() => {
  //Only the clock is faked, so userEvent keeps its real timers
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("HikeAlertDialog – missing hiker (MH-24)", () => {
  it("is an alert dialog named by its title, which takes the focus", () => {
    const { dialog } = renderDialog(missingAlert());

    const title = screen.getByRole("heading", { name: "Ada Rossi has not come back" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleName("Ada Rossi has not come back");
    expect(dialog).toHaveAccessibleDescription(/3 hours late/);
    expect(title).toHaveFocus();
  });

  it("says when the alert was sent and how late the hiker is", () => {
    const { dialog } = renderDialog(missingAlert());

    expect(within(dialog).getByText("Missing hiker · Alert at 18:40")).toBeInTheDocument();
    expect(within(dialog).getByText("3 hours late")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Expected back at 15:40 on Tue 15 Dec");
  });

  it("shows the hiker, the party and the hike", () => {
    const { dialog } = renderDialog(missingAlert());

    expect(within(dialog).getByRole("link", { name: /3331234567/ })).toHaveAttribute(
      "href",
      "tel:3331234567",
    );
    expect(within(dialog).getByText("3 people")).toBeInTheDocument();
    expect(within(dialog).getByText("Monviso summit")).toBeInTheDocument();
    expect(within(dialog).getByText("Via the Chiaretto lake")).toBeInTheDocument();
    const points = within(within(dialog).getByRole("list")).getAllByRole("listitem");
    expect(points.map((point) => point.textContent)).toEqual(["1Chiaretto lake", "2Viso Mozzo"]);
    expect(dialog).toHaveTextContent(/15 December 2026, 07:00/);
    expect(dialog).toHaveTextContent(/15 December 2026, 15:40/);
  });

  it("says what the hiker did not give", () => {
    const { dialog } = renderDialog(
      missingAlert({
        hikeOverrides: {
          passagePoints: [],
          partySize: null,
          hiker: { firstName: "Ada", lastName: "Rossi", phone: null },
        },
      }),
    );

    expect(within(dialog).getByText("No phone number given")).toBeInTheDocument();
    expect(within(dialog).getByText("Not given by the hiker")).toBeInTheDocument();
    expect(within(dialog).getByText("No passage points")).toBeInTheDocument();
    expect(within(dialog).queryByRole("link", { name: /phone/i })).not.toBeInTheDocument();
  });

  it("shows nothing of MH-25: no emergency contact, notes or party members", () => {
    const { dialog } = renderDialog(missingAlert());

    expect(dialog).not.toHaveTextContent(/emergency/i);
    expect(dialog).not.toHaveTextContent(/notes/i);
    expect(dialog).not.toHaveTextContent(/members/i);
  });

  it("says that more alerts follow until the last one", () => {
    const { dialog } = renderDialog(missingAlert({ hoursLate: 5 }));

    expect(dialog).toHaveTextContent("A new alert comes every hour, up to 6 hours");
    expect(dialog).not.toHaveTextContent("This is the last alert");
  });

  it("marks the 6-hour alert as the last one, 'at least' 6 hours late", () => {
    const { dialog } = renderDialog(missingAlert({ hoursLate: 6 }));

    expect(within(dialog).getByText("At least 6 hours late")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("This is the last alert");
  });

  it("adds the date to an alert of an earlier day", () => {
    vi.setSystemTime(new Date("2026-12-16T09:00:00.000Z"));
    const { dialog } = renderDialog(missingAlert());

    expect(within(dialog).getByText("Missing hiker · Alert at Tue 15 Dec, 18:40")).toBeInTheDocument();
  });

  it("shows the position only when several alerts are waiting", () => {
    const { dialog } = renderDialog(missingAlert(), { position: 1, total: 2 });
    expect(within(dialog).getByText("1 of 2")).toBeInTheDocument();
  });

  it("does not show a position for a single alert", () => {
    const { dialog } = renderDialog(missingAlert());
    expect(within(dialog).queryByText(/ of /)).not.toBeInTheDocument();
  });

  it("is acknowledged with the button or Escape, not with a click outside", async () => {
    const { user, onAcknowledge, dialog } = renderDialog(missingAlert());

    fireEvent.mouseDown(outside(dialog));
    expect(onAcknowledge).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onAcknowledge).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole("button", { name: "Acknowledge" }));
    expect(onAcknowledge).toHaveBeenCalledTimes(2);
  });

  it("opens the active hikes page and acknowledges the alert", async () => {
    const { user, onAcknowledge, dialog } = renderDialog(missingAlert());

    const link = within(dialog).getByRole("link", { name: "Open active hikes" });
    expect(link).toHaveAttribute("href", "/staff/hikes");

    await user.click(link);

    expect(onAcknowledge).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Active hikes page")).toBeInTheDocument();
  });

  it("keeps the focus inside the dialog", async () => {
    const { user, dialog } = renderDialog(missingAlert());
    const acknowledge = within(dialog).getByRole("button", { name: "Acknowledge" });
    const openHikes = within(dialog).getByRole("link", { name: "Open active hikes" });

    openHikes.focus();
    await user.tab();
    expect(dialog).toContainElement(document.activeElement);

    acknowledge.focus();
    await user.tab();
    expect(openHikes).toHaveFocus();
  });
});

describe("HikeAlertDialog – hiker returned (MH-24)", () => {
  it("says that the hiker is back and no action is required", () => {
    const { dialog } = renderDialog(returnedAlert());

    const title = screen.getByRole("heading", { name: "Ada Rossi is back" });
    expect(title).toHaveFocus();
    expect(dialog).toHaveAccessibleName("Ada Rossi is back");
    expect(within(dialog).getByText("Hiker back · Alert at 18:55")).toBeInTheDocument();
    expect(within(dialog).getByText("No follow-up action is required.")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("marked the hike as completed at 18:50 on Tue 15 Dec");
  });

  it("shows the hike with its expected return and completion times", () => {
    const { dialog } = renderDialog(returnedAlert());

    expect(within(dialog).getByText("Monviso summit")).toBeInTheDocument();
    expect(within(dialog).getByText("Via the Chiaretto lake")).toBeInTheDocument();
    expect(within(dialog).getByText("Expected return")).toBeInTheDocument();
    expect(within(dialog).getByText("Completed")).toBeInTheDocument();
    expect(dialog).toHaveTextContent(/15 December 2026, 18:50/);
  });

  it("has only an OK button, and no link to the active hikes", async () => {
    const { user, onAcknowledge, dialog } = renderDialog(returnedAlert());

    expect(within(dialog).queryByRole("link", { name: "Open active hikes" })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "OK" }));

    expect(onAcknowledge).toHaveBeenCalledTimes(1);
  });

  it("is not closed by a click outside", () => {
    const { onAcknowledge, dialog } = renderDialog(returnedAlert());

    fireEvent.mouseDown(outside(dialog));

    expect(onAcknowledge).not.toHaveBeenCalled();
  });
});
