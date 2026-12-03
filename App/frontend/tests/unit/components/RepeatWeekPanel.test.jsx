import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RepeatWeekPanel from "../../../src/components/slots/RepeatWeekPanel";
import { copyWeek, getReservationsByDate, getSlotsByDate } from "../../../src/api";
import { ApiError } from "../../../src/api/ApiError";

// Keep the panel independent from the backend and control each API response per test.
vi.mock("../../../src/api", () => ({
  copyWeek: vi.fn(),
  getSlotsByDate: vi.fn(),
  getReservationsByDate: vi.fn(),
}));

//Thursday 3 December 2026: this week starts on 30 November, the first week that can be filled on 7 December
const NOW = new Date("2026-12-03T10:00:00.000Z");
const SOURCE_WEEK = "2026-12-07";
const TARGET_DAY = "2026-12-16"; //a Wednesday: its week, from 14 December, is the one to fill

//A slot of a day, as returned by GET /slots: `hour` is UTC, shown one hour later in hut time (winter)
const slotOn = (id, date, hour, extra = {}) => ({
  id,
  startAt: `${date}T${hour}:00:00.000Z`,
  endAt: `${date}T${hour}:30:00.000Z`,
  totalSeats: 10,
  freeSeats: 10,
  menu: null,
  ...extra,
});

//What the API returns, by day; days not listed have no slots or bookings
let slotsByDate;
let reservationsByDate;

const copyResult = (replacedSlots) => ({ createdSlots: [{ id: 41 }, { id: 42 }], replacedSlots });

//A promise resolved by the test, to control when an answer arrives
function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function renderPanel(props = {}) {
  const handlers = { onCopied: vi.fn(), onSelectDay: vi.fn(), onClose: vi.fn() };
  const user = userEvent.setup();
  const view = render(<RepeatWeekPanel date={TARGET_DAY} {...handlers} {...props} />);
  const rerender = (changes) => view.rerender(<RepeatWeekPanel date={TARGET_DAY} {...handlers} {...props} {...changes} />);
  return { user, rerender, ...handlers };
}

const reviewButton = () => screen.getByRole("button", { name: "Review and confirm" });
const blockReason = () => document.getElementById("repeat-block-reason");
const sourceSelect = () => screen.getByRole("combobox", { name: "Copy from the week" });
const weeksInput = () => screen.getByRole("spinbutton", { name: "Weeks to fill" });
const menusCheckbox = () => screen.getByRole("checkbox", { name: "Copy the menus too" });
const sourceCard = () => screen.getByRole("region", { name: "Copied from" });
const targetCard = () => screen.getByRole("region", { name: "Weeks to fill, now" });

//Renders the panel and waits until both previews are loaded and the copy can be reviewed
async function renderReadyPanel(props) {
  const panel = renderPanel(props);
  await waitFor(() => expect(reviewButton()).toBeEnabled());
  return panel;
}

//Goes from the choices to the "Check and confirm" step and confirms the copy
async function reviewAndConfirm(user) {
  await user.click(reviewButton());
  await user.click(screen.getByRole("button", { name: "Confirm copy" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  //Only Date is faked: promises and the timers used by user-event keep working
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  slotsByDate = {
    "2026-12-07": [slotOn(1, "2026-12-07", "11", { menu: "**Lunch**\n- Barley soup" })],
    "2026-12-09": [slotOn(2, "2026-12-09", "17")],
  };
  reservationsByDate = {};
  getSlotsByDate.mockImplementation(async (date) => slotsByDate[date] ?? []);
  getReservationsByDate.mockImplementation(async (date) => reservationsByDate[date] ?? []);
  copyWeek.mockResolvedValue(copyResult(0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("RepeatWeekPanel", () => {
  it("reviews and copies the previous week into the week of the selected day, then reloads the previews", async () => {
    //The week to fill has a slot with a menu: both are replaced
    slotsByDate["2026-12-14"] = [slotOn(5, "2026-12-14", "11", { menu: "Soup" })];
    const answer = deferred();
    copyWeek.mockReturnValue(answer.promise);
    const { user, onCopied } = await renderReadyPanel();
    expect(screen.getByRole("heading", { name: "Fill the week of 14 – 20 Dec 2026" })).toBeInTheDocument();
    expect(sourceSelect()).toHaveValue(SOURCE_WEEK);
    expect(sourceCard()).toHaveTextContent("2 time slots · 1 with a menu");

    await user.click(reviewButton());
    expect(screen.getByRole("heading", { name: "Check and confirm" })).toHaveFocus();
    expect(screen.getByText("1 existing time slot in the weeks to fill will be replaced.")).toBeInTheDocument();
    expect(screen.getByText("1 menu of the replaced time slots will be deleted with them.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back to choices" }));
    getSlotsByDate.mockClear();
    await reviewAndConfirm(user);

    expect(screen.getByRole("button", { name: "Copying..." })).toBeDisabled();
    await act(async () => answer.resolve(copyResult(0)));
    expect(copyWeek).toHaveBeenCalledWith({
      sourceWeekStart: SOURCE_WEEK,
      targetWeekStart: "2026-12-14",
      weeks: 1,
      copyMenus: false,
    });
    expect(screen.getByRole("heading", { name: "Week filled" })).toHaveFocus();
    expect(screen.getByText("2 time slots created in 1 week. No existing slot was replaced.")).toBeInTheDocument();
    expect(onCopied).toHaveBeenCalledWith(copyResult(0));
    //The data on the server has changed: both weeks are requested again
    await waitFor(() => expect(getSlotsByDate).toHaveBeenCalledTimes(14));
  });

  it("fills several weeks and then offers to copy into the week after them", async () => {
    copyWeek.mockResolvedValue(copyResult(3));
    const { user, onSelectDay } = await renderReadyPanel();
    await user.click(screen.getByRole("button", { name: "One week more" }));
    expect(screen.getByText("From Mon 14 Dec to Sun 27 Dec 2026 · at most 12 weeks at a time")).toBeInTheDocument();
    await waitFor(() => expect(reviewButton()).toBeEnabled());

    await reviewAndConfirm(user);
    expect(await screen.findByText("2 time slots created in 2 weeks. 3 existing slots were replaced.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy another week" }));

    expect(onSelectDay).toHaveBeenCalledWith("2026-12-28");
    expect(screen.getByRole("heading", { name: /^Fill the week of/ })).toHaveFocus();
  });

  it("stays on the same week to copy another week when the next one can't be selected", async () => {
    //29 November 2027 is the last week offered by the week to fill navigator
    slotsByDate["2027-11-22"] = [slotOn(9, "2027-11-22", "11")];
    copyWeek.mockResolvedValue(copyResult(1));
    const { user, onSelectDay } = await renderReadyPanel({ date: "2027-11-29" });
    await reviewAndConfirm(user);
    expect(await screen.findByText(/1 existing slot was replaced\./)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copy another week" }));

    expect(onSelectDay).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Fill the week of 29 Nov – 5 Dec 2027" })).toBeInTheDocument();
  });

  it("refuses a week that has already started and copies this week by default when the previous one is not offered", async () => {
    const { user, rerender, onSelectDay } = renderPanel({ date: "2026-12-02" });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The selected day is in the week of 30 Nov – 6 Dec 2026, which has already started, so it cannot be filled by copying. Choose a week from Mon 7 Dec 2026 on.",
    );
    expect(screen.queryByRole("region", { name: "Weeks to fill, now" })).not.toBeInTheDocument();
    expect(blockReason()).toHaveTextContent("Choose a week that has not started yet in step 1.");
    await user.click(screen.getByRole("button", { name: "Go to 7 – 13 Dec 2026" }));
    expect(onSelectDay).toHaveBeenCalledWith("2026-12-07");

    //A week to fill more than a year ahead: the week before it is not among the weeks offered
    rerender({ date: "2028-06-07" });
    await waitFor(() => expect(sourceSelect()).toHaveValue("2026-11-30"));
  });

  it("shows that the weeks field is empty only once it is left, and refuses more than 12 weeks", async () => {
    const { user } = await renderReadyPanel();
    const less = screen.getByRole("button", { name: "One week less" });
    const more = screen.getByRole("button", { name: "One week more" });

    fireEvent.change(weeksInput(), { target: { value: "" } });
    expect(screen.queryByText("Enter a whole number of weeks from 1 to 12.")).not.toBeInTheDocument();
    expect(blockReason()).toHaveTextContent("Enter the number of weeks to fill.");
    expect(screen.getByText("Starting from this week · at most 12 weeks at a time")).toBeInTheDocument();
    fireEvent.blur(weeksInput());
    expect(screen.getByText("Enter a whole number of weeks from 1 to 12.")).toBeInTheDocument();

    //From a value that is not valid, both buttons start again from 1 week
    fireEvent.change(weeksInput(), { target: { value: "13" } });
    expect(weeksInput()).toHaveAttribute("aria-invalid", "true");
    await user.click(less);
    expect(weeksInput()).toHaveValue(1);
    fireEvent.change(weeksInput(), { target: { value: "13" } });
    await user.click(more);
    expect(weeksInput()).toHaveValue(1);

    await user.click(more);
    await user.click(less);
    expect(weeksInput()).toHaveValue(1);
  });

  it("refuses a week to copy from that has no slots or is one of the weeks to fill", async () => {
    slotsByDate["2026-12-21"] = [slotOn(3, "2026-12-21", "11")];
    const { user } = await renderReadyPanel();

    await user.selectOptions(sourceSelect(), "2026-11-23");
    expect(
      await screen.findByText("The week to copy from has no time slots: choose another one."),
    ).toBeInTheDocument();
    expect(blockReason()).toHaveTextContent(
      "Choose a week to copy from that has time slots and is not one of the weeks to fill.",
    );
    fireEvent.submit(reviewButton().closest("form"));
    expect(screen.queryByRole("heading", { name: "Check and confirm" })).not.toBeInTheDocument();

    await user.selectOptions(sourceSelect(), "2026-12-21");
    await waitFor(() => expect(reviewButton()).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "One week more" }));
    expect(
      screen.getByText("This week is one of the weeks to fill: choose another week to copy from, or fill fewer weeks."),
    ).toBeInTheDocument();
    expect(reviewButton()).toBeDisabled();
  });

  it("blocks the copy when slots of the weeks to fill have bookings, cancelled ones too", async () => {
    //14 December: the only booking was cancelled. 21 December: three booked slots, one never booked
    slotsByDate["2026-12-15"] = [slotOn(20, "2026-12-15", "11")];
    reservationsByDate["2026-12-15"] = [{ id: 7, status: "cancelled", slot: { id: 20 } }];
    slotsByDate["2026-12-22"] = [slotOn(21, "2026-12-22", "11"), slotOn(22, "2026-12-22", "13"), slotOn(23, "2026-12-22", "17")];
    slotsByDate["2026-12-23"] = [slotOn(24, "2026-12-23", "11"), slotOn(25, "2026-12-23", "13")];
    reservationsByDate["2026-12-22"] = [
      { id: 8, status: "confirmed", slot: { id: 21 } },
      { id: 9, status: "cancelled", slot: { id: 21 } },
      { id: 10, status: "confirmed", slot: { id: 22 } },
      { id: 11, status: "confirmed", slot: { id: 23 } },
    ];
    const { user } = renderPanel();

    expect(
      await within(targetCard()).findByText("Tue 15 Dec 12:00 – 12:30 · cancelled booking"),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Tue 15 Dec 12:00 – 12:30 already has bookings, so its week cannot be replaced",
    );
    expect(blockReason()).toHaveTextContent("The weeks to fill contain booked time slots.");

    await user.click(screen.getByRole("button", { name: "One week more" }));

    expect(await within(targetCard()).findByText("Tue 22 Dec 12:00 – 12:30 · booked")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/and others already have bookings, so their weeks cannot be replaced/);
    expect(reviewButton()).toBeDisabled();
  });

  it("copies the menus only when ticked, and unticks the option for a week without menus", async () => {
    slotsByDate["2026-11-23"] = [slotOn(8, "2026-11-23", "11")];
    const { user } = await renderReadyPanel();

    await user.click(menusCheckbox());
    expect(within(sourceCard()).getByText("The menus will be copied with their time slots.")).toBeInTheDocument();
    await user.click(reviewButton());
    expect(screen.getByText("The menus are copied too.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back to choices" }));
    await user.selectOptions(sourceSelect(), "2026-11-23");

    await waitFor(() => expect(menusCheckbox()).toBeDisabled());
    expect(menusCheckbox()).not.toBeChecked();
    expect(menusCheckbox()).toHaveAccessibleDescription("Not available: the week to copy from has no menus.");
  });

  it("offers to try again when the previews could not be loaded", async () => {
    getSlotsByDate.mockImplementation(async (date) => {
      if (date === SOURCE_WEEK) throw new Error("offline");
      return slotsByDate[date] ?? [];
    });
    getReservationsByDate.mockRejectedValue(new Error("offline"));
    const { user } = renderPanel();

    await waitFor(() =>
      expect(blockReason()).toHaveTextContent("Could not load the weeks: use “Try again” in the preview."),
    );
    getSlotsByDate.mockImplementation(async (date) => slotsByDate[date] ?? []);
    getReservationsByDate.mockResolvedValue([]);
    await user.click(within(sourceCard()).getByRole("button", { name: "Try again" }));
    await user.click(within(targetCard()).getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(reviewButton()).toBeEnabled());
  });

  it("shows an error about the weeks to fill next to them and waits for another choice", async () => {
    copyWeek.mockRejectedValue(new ApiError(409, "SLOT_OVERLAP", "A copied slot overlaps."));
    const { user } = await renderReadyPanel();

    await reviewAndConfirm(user);

    const error = await within(targetCard()).findByRole("alert");
    expect(error).toHaveTextContent(/A copied time slot would overlap an existing slot just outside the weeks to fill/);
    expect(error).toHaveFocus();
    expect(blockReason()).toHaveTextContent("Choose other weeks to fill: the copy failed for these.");
    await user.click(screen.getByRole("button", { name: "One week more" }));
    expect(within(targetCard()).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an error about the week to copy under it and waits for another week", async () => {
    copyWeek.mockRejectedValue(new ApiError(404, "NO_SLOTS_IN_SOURCE_WEEK", "No slots."));
    const { user } = await renderReadyPanel();

    await reviewAndConfirm(user);

    const error = await screen.findByRole("alert");
    expect(error).toHaveTextContent("The week to copy from has no time slots: choose another one.");
    expect(error).toHaveFocus();
    expect(blockReason()).toHaveTextContent("Choose another week to copy from: the copy failed for this one.");
  });

  it("shows a general error above the form and lets the user try again", async () => {
    copyWeek.mockRejectedValue(new TypeError("Failed to fetch"));
    const { user } = await renderReadyPanel();

    await reviewAndConfirm(user);

    const error = await screen.findByRole("alert");
    expect(error).toHaveTextContent("Could not reach the server. Nothing was changed: try again.");
    expect(error).toHaveFocus();
    await waitFor(() => expect(reviewButton()).toBeEnabled());
  });
});
