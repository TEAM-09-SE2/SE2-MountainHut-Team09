//A slot in the week view, as a button that selects it: booked / total seats, free seats,
//number of bookings, the bar and the status. Also exports the sentence read by screen readers.
import React from "react";
import { formatTimeRange } from "../../utils/bookingFormat";
import {
  STATUS,
  STATUS_LABELS,
  bookingsLabel,
  freeLabel,
  slotName,
} from "../../utils/occupancy";
import { OccupancyBar, STATUS_STYLES, StatusBadge } from "./OccupancyStatus";

//Everything a screen reader needs about a slot, in one sentence
export const slotSummary = (slot, status) =>
  `${slotName(slot)}: ${slot.bookedSeats} of ${slot.totalSeats} seats booked, ${freeLabel(slot.freeSeats)}, ${bookingsLabel(slot.reservationCount)}. ${STATUS_LABELS[status]}.`;

//One slot of the week: booked / total, free seats and bookings, the bar and the status.
//`showTime` adds the time range, for the list of days where there is no time column.
export default function SlotOccupancyButton({ slot, status, selected, showTime = false, onSelect }) {
  const concluded = status === STATUS.CONCLUDED;
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={slotSummary(slot, status)}
      onClick={() => onSelect(slot.id)}
      className={`cursor-pointer w-full text-left rounded-lg border px-2.5 py-2 transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
        STATUS_STYLES[status].surface
      } ${selected ? "ring-2 ring-emerald-600 border-emerald-600" : ""}`}
    >
      {showTime && (
        <span className="block text-xs font-semibold text-slate-600 mb-0.5">
          {formatTimeRange(slot.startAt, slot.endAt)}
        </span>
      )}
      <span className={`block text-base font-bold ${concluded ? "text-slate-600" : "text-slate-900"}`}>
        {slot.bookedSeats} / {slot.totalSeats}
      </span>
      <span className="block text-xs text-slate-600">
        {freeLabel(slot.freeSeats)} · {bookingsLabel(slot.reservationCount)}
      </span>
      <OccupancyBar
        booked={slot.bookedSeats}
        total={slot.totalSeats}
        status={status}
        className="my-1.5"
      />
      <StatusBadge status={status} />
    </button>
  );
}
