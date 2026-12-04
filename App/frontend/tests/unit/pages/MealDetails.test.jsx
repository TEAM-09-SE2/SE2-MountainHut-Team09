import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import MealDetails from "../../../src/pages/MealDetails";
import { fetchSlotsByDate } from "../../../src/services/reservationApi";
import { todayAtHut } from "../../../src/utils/bookingFormat";

vi.mock("../../../src/services/reservationApi", () => ({
  fetchSlotsByDate: vi.fn(),
}));
vi.mock("../../../src/components/common/Navbar", () => ({
  default: () => null,
}));

const DATE = "2099-06-21";
const NEXT_DATE = "2099-06-22";
const HOUR = 60 * 60 * 1000;

const slot = (id, startAt, endAt, extra = {}) => ({
  id,
  startAt,
  endAt,
  totalSeats: 24,
  freeSeats: 12,
  bookable: true,
  menu: null,
  ...extra,
});
const LUNCH = slot(3, `${DATE}T10:00:00.000Z`, `${DATE}T11:00:00.000Z`, {
  menu: "**Lunch**\n- Barley soup\n  - *vegetarian*\n- Blueberry tart",
});
const DINNER = slot(5, `${DATE}T17:30:00.000Z`, `${DATE}T19:00:00.000Z`);

const hoursFromNow = (hours) => new Date(Date.now() + hours * HOUR).toISOString();

function CurrentLocation() {
  const { pathname, search, state } = useLocation();
  return (
    <pre data-testid="location">
      {JSON.stringify({ path: `${pathname}${search}`, state })}
    </pre>
  );
}

function renderPage(path = `/meals?date=${DATE}`) {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/meals"
          element={
            <>
              <MealDetails />
              <CurrentLocation />
            </>
          }
        />
        <Route path="*" element={<CurrentLocation />} />
      </Routes>
    </MemoryRouter>,
  );
  return user;
}

const deferred = () => Promise.withResolvers();
const currentLocation = () => JSON.parse(screen.getByTestId("location").textContent);
const slotCards = () => screen.findAllByRole("article");
const dateInput = () => screen.getByLabelText("Select date");
const todayButton = () => screen.queryByRole("button", { name: "Back to today" });
const bookLink = (card) => within(card).queryByRole("link", { name: "Check availability & book" });

beforeEach(() => {
  vi.clearAllMocks();
  fetchSlotsByDate.mockResolvedValue([LUNCH, DINNER]);
});

describe("MealDetails date selection", () => {
  it("shows a loading state, then the slots of the date in the URL", async () => {
    const request = deferred();
    fetchSlotsByDate.mockReturnValueOnce(request.promise);
    renderPage();

    expect(screen.getByRole("status")).toHaveTextContent("Loading meal slots and menus...");
    expect(fetchSlotsByDate).toHaveBeenCalledWith(DATE);
    expect(screen.getByText("Sunday, 21 June 2099")).toBeInTheDocument();

    await act(async () => request.resolve([LUNCH]));

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(1);
  });

  it("opens on today at the hut when the URL has no date", async () => {
    renderPage("/meals");

    await slotCards();
    expect(fetchSlotsByDate).toHaveBeenCalledWith(todayAtHut());
    expect(dateInput()).toHaveValue(todayAtHut());
    expect(todayButton()).not.toBeInTheDocument();
  });

  it("ignores a date in the URL that is not in the YYYY-MM-DD format", async () => {
    renderPage("/meals?date=21-06-2099");

    await slotCards();
    expect(fetchSlotsByDate).toHaveBeenCalledTimes(1);
    expect(fetchSlotsByDate).toHaveBeenCalledWith(todayAtHut());
  });

  it.each(["2099-02-30", "2099-13-01", "2098-02-29"])(
    "opens on today when the date %s in the URL does not exist",
    async (date) => {
      renderPage(`/meals?date=${date}`);

      await slotCards();
      expect(fetchSlotsByDate).toHaveBeenCalledTimes(1);
      expect(fetchSlotsByDate).toHaveBeenCalledWith(todayAtHut());
      expect(screen.queryByText("Invalid Date")).not.toBeInTheDocument();
    },
  );

  it("accepts the 29th of February in a leap year", async () => {
    renderPage("/meals?date=2096-02-29");

    await slotCards();
    expect(fetchSlotsByDate).toHaveBeenCalledWith("2096-02-29");
    expect(screen.getByText("Wednesday, 29 February 2096")).toBeInTheDocument();
  });

  it("loads the new day and keeps it in the URL when the date changes", async () => {
    renderPage();
    await slotCards();
    fetchSlotsByDate.mockResolvedValueOnce([slot(9, `${NEXT_DATE}T10:00:00.000Z`, `${NEXT_DATE}T11:00:00.000Z`)]);

    fireEvent.change(dateInput(), { target: { value: NEXT_DATE } });

    expect(fetchSlotsByDate).toHaveBeenLastCalledWith(NEXT_DATE);
    expect(await screen.findByText("Monday, 22 June 2099")).toBeInTheDocument();
    expect(await slotCards()).toHaveLength(1);
    expect(currentLocation().path).toBe(`/meals?date=${NEXT_DATE}`);
  });

  it("keeps the current day when the date input is cleared", async () => {
    renderPage();
    await slotCards();

    fireEvent.change(dateInput(), { target: { value: "" } });

    expect(fetchSlotsByDate).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Sunday, 21 June 2099")).toBeInTheDocument();
    expect(currentLocation().path).toBe(`/meals?date=${DATE}`);
  });

  it("goes back to today with the Back to today button", async () => {
    const user = renderPage();
    await slotCards();

    await user.click(todayButton());

    expect(fetchSlotsByDate).toHaveBeenLastCalledWith(todayAtHut());
    expect(currentLocation().path).toBe(`/meals?date=${todayAtHut()}`);
    expect(todayButton()).not.toBeInTheDocument();
  });

  it("shows only the last chosen day when an older answer arrives late", async () => {
    const first = deferred();
    const second = deferred();
    fetchSlotsByDate.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    renderPage();

    fireEvent.change(dateInput(), { target: { value: NEXT_DATE } });
    await act(async () => second.resolve([slot(9, `${NEXT_DATE}T16:00:00.000Z`, `${NEXT_DATE}T17:00:00.000Z`)]));
    await act(async () => first.resolve([LUNCH, DINNER]));

    const cards = await slotCards();
    expect(cards).toHaveLength(1);
    expect(cards[0]).toHaveTextContent("18:00 – 19:00");
  });

  it("ignores an error from an older request after a newer day has loaded", async () => {
    const first = deferred();
    fetchSlotsByDate.mockReturnValueOnce(first.promise).mockResolvedValueOnce([LUNCH]);
    renderPage();

    fireEvent.change(dateInput(), { target: { value: NEXT_DATE } });
    await slotCards();
    await act(async () => first.reject(new TypeError("Failed to fetch")));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(1);
  });
});

describe("MealDetails slots and menus", () => {
  it("lists the slots in time order with their range in hut time", async () => {
    fetchSlotsByDate.mockResolvedValue([DINNER, LUNCH]);
    renderPage();

    const cards = await slotCards();
    expect(within(cards[0]).getByRole("heading", { level: 2 })).toHaveTextContent("12:00 – 13:00");
    expect(within(cards[1]).getByRole("heading", { level: 2 })).toHaveTextContent("19:30 – 21:00");
  });

  it("shows each slot's own menu formatted, and a notice for slots without a menu", async () => {
    const blank = slot(4, `${DATE}T11:00:00.000Z`, `${DATE}T12:00:00.000Z`, { menu: "  \n " });
    fetchSlotsByDate.mockResolvedValue([LUNCH, blank, DINNER]);
    renderPage();

    const [lunch, second, dinner] = await slotCards();
    expect(within(lunch).getByText("Lunch", { selector: "strong" })).toBeInTheDocument();
    const [list, nested] = within(lunch).getAllByRole("list");
    expect(list).toContainElement(nested);
    expect(within(list).getByText("Barley soup")).toBeInTheDocument();
    expect(within(nested).getByText("vegetarian", { selector: "em" })).toBeInTheDocument();
    expect(within(lunch).queryByText("Menu not available yet")).not.toBeInTheDocument();
    for (const card of [second, dinner]) {
      expect(within(card).getByText("Menu not available yet")).toBeInTheDocument();
      expect(within(card).queryByText("Barley soup")).not.toBeInTheDocument();
    }
  });

  it("shows HTML and links written in a menu as plain text", async () => {
    const markup = '<img src="x" alt="Injected"><script>alert(1)</script>\n[Book](/book-table)';
    fetchSlotsByDate.mockResolvedValue([{ ...LUNCH, menu: markup }]);
    renderPage();

    const [card] = await slotCards();
    expect(card).toHaveTextContent('<img src="x" alt="Injected"><script>alert(1)</script>');
    expect(card).toHaveTextContent("[Book](/book-table)");
    expect(card.querySelector("img, script")).toBeNull();
    expect(within(card).queryByRole("link", { name: "Book" })).not.toBeInTheDocument();
  });

  it.each([
    { name: "available", freeSeats: 6, totalSeats: 24, badge: "Available", detail: "6 of 24 seats free" },
    { name: "few seats left", freeSeats: 5, totalSeats: 24, badge: "Few seats left", detail: "5 of 24 seats free" },
    { name: "last seat of a one-seat slot", freeSeats: 1, totalSeats: 1, badge: "Few seats left", detail: "1 of 1 seat free" },
  ])("shows a bookable $name slot with its free seats", async ({ freeSeats, totalSeats, badge, detail }) => {
    fetchSlotsByDate.mockResolvedValue([{ ...LUNCH, freeSeats, totalSeats }]);
    renderPage();

    const [card] = await slotCards();
    expect(card).toHaveTextContent(badge);
    expect(card).toHaveTextContent(detail);
    expect(bookLink(card)).toBeInTheDocument();
    expect(card).not.toHaveTextContent("Not bookable");
  });

  it("shows a full slot as not bookable", async () => {
    fetchSlotsByDate.mockResolvedValue([{ ...LUNCH, freeSeats: 0 }]);
    renderPage();

    const [card] = await slotCards();
    expect(card).toHaveTextContent("Full");
    expect(card).toHaveTextContent("No seats remaining for this slot.");
    expect(card).toHaveTextContent("Not bookable");
    expect(bookLink(card)).not.toBeInTheDocument();
    expect(within(card).getByRole("link", { name: "Check availability" })).toBeInTheDocument();
  });

  it.each([
    { when: "has ended", start: -3, end: -2, reason: "This meal slot has already ended." },
    { when: "has started", start: -0.5, end: 1, reason: "This meal slot has already started." },
    { when: "starts within two hours", start: 1, end: 2, reason: "Online bookings close 2 hours before the slot starts." },
  ])("explains why booking is closed when the slot $when", async ({ start, end, reason }) => {
    fetchSlotsByDate.mockResolvedValue([
      slot(2, hoursFromNow(start), hoursFromNow(end), { bookable: false, freeSeats: 0 }),
    ]);
    renderPage();

    const [card] = await slotCards();
    expect(card).toHaveTextContent("Booking closed");
    expect(card).toHaveTextContent(reason);
    expect(card).toHaveTextContent("Not bookable");
    expect(card).not.toHaveTextContent("Full");
    expect(bookLink(card)).not.toBeInTheDocument();
  });
});

describe("MealDetails empty and error states", () => {
  it("tells the user when the day has no slots and focuses the date picker on request", async () => {
    fetchSlotsByDate.mockResolvedValue([]);
    const user = renderPage();

    expect(
      await screen.findByRole("heading", { name: "No meal slots scheduled for this date" }),
    ).toBeInTheDocument();
    dateInput().showPicker = vi.fn();
    await user.click(screen.getByRole("button", { name: "Change date" }));

    expect(dateInput()).toHaveFocus();
    expect(dateInput().showPicker).toHaveBeenCalledTimes(1);
  });

  it("still focuses the date input in browsers without a date picker", async () => {
    fetchSlotsByDate.mockResolvedValue([]);
    const user = renderPage();

    await user.click(await screen.findByRole("button", { name: "Change date" }));

    expect(dateInput()).toHaveFocus();
  });

  it("treats a response without a slot list as an empty day", async () => {
    fetchSlotsByDate.mockResolvedValue(null);
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "No meal slots scheduled for this date" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  it("shows the API error message instead of an empty day", async () => {
    fetchSlotsByDate.mockRejectedValue(
      Object.assign(new Error("date is required, format YYYY-MM-DD."), { status: 400 }),
    );
    renderPage();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load meal details");
    expect(alert).toHaveTextContent("date is required, format YYYY-MM-DD.");
    expect(screen.queryByText("No meal slots scheduled for this date")).not.toBeInTheDocument();
  });

  it("shows a connection error and loads the same day again on retry", async () => {
    fetchSlotsByDate.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const user = renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to connect to Skyreach Hut. Please check your connection and try again.",
    );
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await slotCards()).toHaveLength(2);
    expect(fetchSlotsByDate).toHaveBeenCalledTimes(2);
    expect(fetchSlotsByDate).toHaveBeenLastCalledWith(DATE);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("MealDetails links to the availability check", () => {
  it("sends a bookable slot to the availability check with its day and start time, to choose the party size", async () => {
    const user = renderPage();
    const [lunch, dinner] = await slotCards();

    expect(bookLink(dinner)).toHaveAttribute("href", `/availability?date=${DATE}&time=19%3A30`);
    expect(within(lunch).queryByRole("button")).not.toBeInTheDocument();
    await user.click(bookLink(lunch));

    expect(currentLocation()).toEqual({ path: `/availability?date=${DATE}&time=12%3A00`, state: null });
  });

  it("still lets the user check a slot that cannot be booked", async () => {
    fetchSlotsByDate.mockResolvedValue([{ ...DINNER, freeSeats: 0 }]);
    const user = renderPage();
    const [dinner] = await slotCards();

    await user.click(within(dinner).getByRole("link", { name: "Check availability" }));

    expect(currentLocation().path).toBe(`/availability?date=${DATE}&time=19%3A30`);
  });

  it("links the side panel to the availability check for the chosen day", async () => {
    renderPage();
    await slotCards();

    expect(screen.getByRole("link", { name: "Go to availability check" })).toHaveAttribute(
      "href",
      `/availability?date=${DATE}`,
    );
  });
});
