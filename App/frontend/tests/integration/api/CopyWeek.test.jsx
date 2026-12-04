import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import SlotCapacity from "../../../src/pages/SlotCapacity";

// Keep navigation/auth concerns out of these tests so they focus on page-to-API behavior.
vi.mock("../../../src/components/common/Navbar", () => ({
  default: () => null,
}));

const API = "http://localhost:4000/api/v1";
//Thursday 3 December 2026: the week of 30 November is copied into the first week that can be filled
const NOW = new Date("2026-12-03T10:00:00.000Z");

const SOURCE_SLOT = {
  id: 3,
  startAt: "2026-11-30T11:00:00.000Z",
  endAt: "2026-11-30T12:00:00.000Z",
  totalSeats: 10,
  freeSeats: 10,
  bookable: false,
  menu: null,
};
const COPIED_SLOT = { ...SOURCE_SLOT, id: 50, startAt: "2026-12-07T11:00:00.000Z", endAt: "2026-12-07T12:00:00.000Z" };

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

//A backend with one slot in the week of 30 November; `copyAnswer` is the answer to the copy.
//`targetDay` optionally puts in the week to fill a day with its slots and bookings.
function stubBackend(copyAnswer, targetDay = { date: null, slots: [], reservations: [] }) {
  let copied = false;
  fetch.mockImplementation(async (url) => {
    if (url === `${API}/slots/copy-week`) {
      copied = copyAnswer.status === 201;
      return copyAnswer;
    }
    const date = new URL(url).searchParams.get("date");
    if (url.startsWith(`${API}/reservations?`)) {
      return jsonResponse(date === targetDay.date ? targetDay.reservations : []);
    }
    if (date === "2026-11-30") return jsonResponse([SOURCE_SLOT]);
    if (date === "2026-12-07" && copied) return jsonResponse([COPIED_SLOT]);
    if (date === targetDay.date) return jsonResponse(targetDay.slots);
    return jsonResponse([]);
  });
}

//Opens the "Copy a week" tab and goes to the confirmation of the copy
async function confirmCopy() {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={["/staff/slots?mode=copy"]}>
      <SlotCapacity />
    </MemoryRouter>,
  );
  const reviewButton = await screen.findByRole("button", { name: "Review and confirm" });
  await waitFor(() => expect(reviewButton).toBeEnabled());
  await user.click(reviewButton);
  await user.click(screen.getByRole("button", { name: "Confirm copy" }));
  return user;
}

beforeEach(() => {
  //Only Date is faked: promises and the timers used by user-event keep working
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Copy a week API integration", () => {
  it("checks the bookings of the week to fill, copies the week and shows the new slots in 'Edit a day'", async () => {
    stubBackend(jsonResponse({ createdSlots: [COPIED_SLOT], replacedSlots: 0 }, 201));

    const user = await confirmCopy();

    expect(fetch).toHaveBeenCalledWith(
      `${API}/reservations?date=2026-12-07`,
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
    expect(fetch).toHaveBeenCalledWith(
      `${API}/slots/copy-week`,
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({
          sourceWeekStart: "2026-11-30",
          targetWeekStart: "2026-12-07",
          weeks: 1,
          copyMenus: false,
        }),
      }),
    );
    expect(await screen.findByText("1 time slot created in 1 week. No existing slot was replaced.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit the days of this week" }));

    expect(await screen.findByText("Saved · 10 seats")).toBeInTheDocument();
  });

  it("blocks the copy before sending it when a slot of the week to fill has only a cancelled booking", async () => {
    //All the seats of the slot are free again, but its cancelled booking is kept as history
    const bookedSlot = { ...SOURCE_SLOT, id: 60, startAt: "2026-12-08T11:00:00.000Z", endAt: "2026-12-08T12:00:00.000Z" };
    stubBackend(jsonResponse({ createdSlots: [], replacedSlots: 0 }, 201), {
      date: "2026-12-08",
      slots: [bookedSlot],
      reservations: [{ id: 31, status: "cancelled", slot: { id: 60, startAt: bookedSlot.startAt, endAt: bookedSlot.endAt } }],
    });
    render(
      <MemoryRouter initialEntries={["/staff/slots?mode=copy"]}>
        <SlotCapacity />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Tue 8 Dec 12:00 – 13:00 · cancelled booking")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      `${API}/reservations?date=2026-12-08`,
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
    expect(screen.getByRole("button", { name: "Review and confirm" })).toBeDisabled();
    expect(fetch).not.toHaveBeenCalledWith(`${API}/slots/copy-week`, expect.anything());
  });

  it("explains a copy refused by the server with the message of its error code", async () => {
    stubBackend(
      jsonResponse(
        { error: "TARGET_WEEK_HAS_RESERVATIONS", message: "A slot of a target week has reservations." },
        409,
      ),
    );

    await confirmCopy();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /A time slot in the weeks to fill has bookings, possibly cancelled ones/,
    );
  });
});
