import { formatTimeRange } from "../../utils/bookingFormat";
import { MAX_COPY_WEEKS, formatShortDay } from "../../utils/weeks";
import { ERROR_MESSAGES } from "./copyWeekErrors";

export const slotLabel = (date, slot) => `${formatShortDay(date)} ${formatTimeRange(slot.startAt, slot.endAt)}`;
//A slot is booked if it has at least one booking of any status: the API refuses to replace it even when
//the booking was cancelled, because cancelled bookings are kept as history (MH-08).
//`bookings` comes from GET /reservations; freeSeats only counts confirmed bookings, so it is a fallback.
export const isBooked = (slot) =>
  slot.bookings ? slot.bookings.confirmed + slot.bookings.cancelled > 0 : slot.freeSeats < slot.totalSeats;

//" · booked" or " · cancelled booking", next to a booked slot in the preview
export const bookingNote = (slot) => {
  if (!isBooked(slot)) return "";
  return slot.bookings?.confirmed === 0 ? " · cancelled booking" : " · booked";
};

function bookedSlotsMessage(bookedSlots) {
  const listed = bookedSlots.slice(0, 3).map(({ date, slot }) => slotLabel(date, slot)).join(", ");
  const more = bookedSlots.length > 3 ? " and others" : "";
  const subject = bookedSlots.length === 1 ? "has bookings, so its week" : "have bookings, so their weeks";
  return `${listed}${more} already ${subject} cannot be replaced (cancelled bookings count too: they are kept as history). Fill fewer weeks or another week.`;
}

//Problems found before confirming, each next to the part of the form it refers to,
//and the reason why "Review and confirm" is disabled (null when it can be used)
export function findProblems({
  weeksValid,
  weeksTyping,
  sourceIncluded,
  sourceEmpty,
  bookedSlots,
  apiError,
  targetStarted,
  previewFailed,
  loading,
}) {
  //An empty field that is still being typed in is not an error yet: the button only explains what is missing
  const weeksError = weeksValid || weeksTyping ? null : `Enter a whole number of weeks from 1 to ${MAX_COPY_WEEKS}.`;

  let sourceError = apiError?.field === "source" ? apiError.message : null;
  if (sourceIncluded) {
    sourceError = "This week is one of the weeks to fill: choose another week to copy from, or fill fewer weeks.";
  } else if (sourceEmpty) {
    sourceError = ERROR_MESSAGES.NO_SLOTS_IN_SOURCE_WEEK.message;
  }

  let targetError = apiError?.field === "target" ? apiError.message : null;
  if (bookedSlots.length > 0) targetError = bookedSlotsMessage(bookedSlots);

  const reasons = [
    [targetStarted, "Choose a week that has not started yet in step 1."],
    [!weeksValid, "Enter the number of weeks to fill."],
    [sourceIncluded || sourceEmpty, "Choose a week to copy from that has time slots and is not one of the weeks to fill."],
    [bookedSlots.length > 0, "The weeks to fill contain booked time slots."],
    //An API error about the choices (e.g. SLOT_OVERLAP with a slot outside the weeks to fill, which the preview
    //cannot see): the same choices would get the same answer, so the button waits for a change. apiError is reset
    //by every change. General errors (network, 5xx) have no field and can be retried.
    [apiError?.field === "target", "Choose other weeks to fill: the copy failed for these."],
    [apiError?.field === "source", "Choose another week to copy from: the copy failed for this one."],
    [previewFailed, "Could not load the weeks: use “Try again” in the preview."],
    [loading, "Loading the weeks..."],
  ];
  const blockReason = reasons.find(([problem]) => problem)?.[1] ?? null;

  return {
    weeksError,
    sourceError,
    targetError,
    generalError: apiError && !apiError.field ? apiError.message : null,
    blockReason,
  };
}
