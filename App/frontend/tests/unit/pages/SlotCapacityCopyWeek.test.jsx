import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import SlotCapacity from "../../../src/pages/SlotCapacity";
import { copyWeek, getReservationsByDate, getSlot, getSlotsByDate } from "../../../src/api";

// Keep the page tests independent from the backend and control each API response per test.
vi.mock("../../../src/api", () => ({
  createSlot: vi.fn(),
  getSlot: vi.fn(),
  getSlotsByDate: vi.fn(),
  copyWeek: vi.fn(),
  getReservationsByDate: vi.fn(),
}));

// The navigation bar uses authentication state, which is outside this page's scope.
vi.mock("../../../src/components/common/Navbar", () => ({
  default: () => null,
}));

//Thursday 3 December 2026: the first week that can be filled starts on Monday 7 December
const NOW = new Date("2026-12-03T10:00:00.000Z");
const FIRST_FILLABLE_WEEK = "2026-12-07";

//This week has one slot, so it can be copied into the next one
const THIS_WEEK_SLOT = {
  id: 3,
  startAt: "2026-11-30T11:00:00.000Z",
  endAt: "2026-11-30T12:00:00.000Z",
  totalSeats: 10,
  freeSeats: 10,
  menu: null,
};

//Shows the query string of the page, to check which tab is kept in the URL
function LocationSearch() {
  return <output aria-label="Query string">{useLocation().search}</output>;
}

function renderSlotCapacity(url = "/staff/slots") {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[url]}>
      <SlotCapacity />
      <LocationSearch />
    </MemoryRouter>,
  );
  return user;
}

const dayTab = () => screen.getByRole("tab", { name: "Edit a day" });
const copyTab = () => screen.getByRole("tab", { name: "Copy a week" });
const weekToFill = () => screen.getByRole("combobox", { name: "Week to fill" });
const querystring = () => screen.getByRole("status", { name: "Query string" });
//The arrows next to the list of the weeks to fill (the week to copy has its own arrows)
const weekToFillButton = (name) =>
  within(weekToFill().parentElement.parentElement).getByRole("button", { name });

beforeEach(() => {
  vi.clearAllMocks();
  //Only Date is faked: promises and the timers used by user-event keep working
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  getSlotsByDate.mockImplementation(async (date) => (date === "2026-11-30" ? [THIS_WEEK_SLOT] : []));
  getReservationsByDate.mockResolvedValue([]);
  getSlot.mockResolvedValue({ tables: [] });
  copyWeek.mockResolvedValue({ createdSlots: [{ id: 50 }], replacedSlots: 0 });
});

afterEach(() => {
  vi.useRealTimers();
  // Restore spies such as window.confirm after each test.
  vi.restoreAllMocks();
});

describe("SlotCapacity copy a week", () => {
  it("switches between the tabs, keeping 'Copy a week' in the URL and starting from the first week that can be filled", async () => {
    const user = renderSlotCapacity();
    await screen.findByText("No time slots for this day");
    expect(dayTab()).toHaveAttribute("aria-selected", "true");

    //Keyboard, as in the WAI-ARIA tabs pattern: other keys are ignored, the arrows move between the tabs
    dayTab().focus();
    await user.keyboard("a{ArrowRight}");

    expect(copyTab()).toHaveAttribute("aria-selected", "true");
    expect(querystring()).toHaveTextContent("?mode=copy");
    //The day of the page (1 November) is in a week that has already started: the page moves to the next week
    await waitFor(() => expect(weekToFill()).toHaveValue(FIRST_FILLABLE_WEEK));
    expect(screen.queryByLabelText("Date")).not.toBeInTheDocument();

    await user.click(dayTab());

    expect(querystring()).toBeEmptyDOMElement();
    expect(screen.getByLabelText("Date")).toHaveValue(FIRST_FILLABLE_WEEK);
  });

  it("keeps a started week while the user keeps the unsaved slots, and moves with the arrows once confirmed", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = renderSlotCapacity();
    await screen.findByText("No time slots for this day");
    await user.click(screen.getByRole("button", { name: /Add time slot/ }));

    await user.click(copyTab());

    expect(confirm).toHaveBeenCalled();
    expect(await screen.findByRole("alert")).toHaveTextContent(/which has already started/);
    expect(weekToFill()).toHaveValue("");

    confirm.mockReturnValue(true);
    await user.click(weekToFillButton("Next week"));
    expect(weekToFill()).toHaveValue(FIRST_FILLABLE_WEEK);
    await user.click(weekToFillButton("Next week"));
    await user.click(weekToFillButton("Previous week"));
    expect(weekToFill()).toHaveValue(FIRST_FILLABLE_WEEK);
  });

  it("opens 'Copy a week' from its URL and shows the copied slots in 'Edit a day' after the copy", async () => {
    const user = renderSlotCapacity("/staff/slots?mode=copy");
    const reviewButton = await screen.findByRole("button", { name: "Review and confirm" });
    await waitFor(() => expect(reviewButton).toBeEnabled());
    const copied = { ...THIS_WEEK_SLOT, id: 50, startAt: "2026-12-07T11:00:00.000Z", endAt: "2026-12-07T12:00:00.000Z" };
    getSlotsByDate.mockImplementation(async (date) => (date === FIRST_FILLABLE_WEEK ? [copied] : []));

    await user.click(reviewButton);
    await user.click(screen.getByRole("button", { name: "Confirm copy" }));
    await user.click(await screen.findByRole("button", { name: "Edit the days of this week" }));

    expect(copyWeek).toHaveBeenCalledWith({
      sourceWeekStart: "2026-11-30",
      targetWeekStart: FIRST_FILLABLE_WEEK,
      weeks: 1,
      copyMenus: false,
    });
    expect(dayTab()).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Date")).toHaveValue(FIRST_FILLABLE_WEEK);
    const panel = screen.getByRole("tabpanel", { name: "Edit a day" });
    expect(await within(panel).findAllByText(/12:00/)).not.toHaveLength(0);
  });
});
