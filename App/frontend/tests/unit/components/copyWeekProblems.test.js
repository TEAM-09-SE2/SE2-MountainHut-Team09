import { bookingNote, isBooked } from "../../../src/components/slots/copyWeekProblems";

describe("copy week problems", () => {
  //The panel always loads the bookings of the weeks to fill: without them only confirmed bookings are seen
  it("falls back to the free seats when the bookings of a slot were not loaded", () => {
    const slot = { id: 1, totalSeats: 10, freeSeats: 10 };

    expect(isBooked(slot)).toBe(false);
    expect(isBooked({ ...slot, freeSeats: 6 })).toBe(true);
    expect(bookingNote({ ...slot, freeSeats: 6 })).toBe(" · booked");
  });
});
