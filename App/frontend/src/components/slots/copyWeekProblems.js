import { formatTimeRange } from "../../utils/bookingFormat";
import { MAX_COPY_WEEKS, formatShortDay } from "../../utils/weeks";
import { ERROR_MESSAGES } from "./copyWeekErrors";

export const slotLabel = (date, slot) => `${formatShortDay(date)} ${formatTimeRange(slot.startAt, slot.endAt)}`;
//GET /slots only shows confirmed bookings, as seats taken: cancelled ones are checked by the API at the end
export const isBooked = (slot) => slot.freeSeats < slot.totalSeats;

function bookedSlotsMessage(bookedSlots) {
  const listed = bookedSlots.slice(0, 3).map(({ date, slot }) => slotLabel(date, slot)).join(", ");
  const more = bookedSlots.length > 3 ? " and others" : "";
  const subject = bookedSlots.length === 1 ? "has bookings, so its week" : "have bookings, so their weeks";
  return `${listed}${more} already ${subject} cannot be replaced. Fill fewer weeks or another week.`;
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
