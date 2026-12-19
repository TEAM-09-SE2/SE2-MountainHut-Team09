//Detail of the slot selected in the week view: its numbers, one tile per table with its booked
//and free seats, and a link to the bookings of that slot.
import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, X } from "lucide-react";
import { formatTimeRange } from "../../utils/bookingFormat";
import {
  STATUS,
  bookingsLabel,
  bookingsLink,
  formatDay,
  freeLabel,
  seatsLabel,
  slotDay,
} from "../../utils/occupancy";
import { OccupancyBar, StatusBadge } from "./OccupancyStatus";

const tableStatus = (table, slotStatus) => {
  if (slotStatus === STATUS.CONCLUDED) return STATUS.CONCLUDED;
  return table.freeSeats <= 0 ? STATUS.FULL : STATUS.AVAILABLE;
};

//Detail of the selected slot, under the week grid: one tile per table and the link to its bookings
export default function SlotOccupancyDetail({ slot, status, onClose }) {
  const day = slotDay(slot);
  return (
    <section
      aria-labelledby="occupancy-detail-heading"
      className="mt-6 bg-white rounded-2xl border border-slate-100 shadow-xs p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="occupancy-detail-heading" className="text-base font-bold text-slate-900">
            {formatDay(day)} · {formatTimeRange(slot.startAt, slot.endAt)}
          </h3>
          <p className="text-sm text-slate-600 mt-0.5">
            {slot.bookedSeats} of {seatsLabel(slot.totalSeats)} booked · {freeLabel(slot.freeSeats)} ·{" "}
            {bookingsLabel(slot.reservationCount)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={status} />
          <Link
            to={bookingsLink(day, slot.id)}
            className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
          >
            See the bookings of this slot
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close the slot detail"
            className="cursor-pointer p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {slot.tables.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">This slot has no tables.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Tables">
          {slot.tables.map((table) => {
            const statusOfTable = tableStatus(table, status);
            return (
              <li key={table.tableNumber} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-bold text-slate-900">Table {table.tableNumber}</span>
                  <span className="text-xs text-slate-500">{seatsLabel(table.seats)}</span>
                </div>
                <OccupancyBar
                  booked={table.bookedSeats}
                  total={table.seats}
                  status={statusOfTable}
                  className="my-2"
                />
                <p className="text-xs text-slate-600">
                  {table.bookedSeats}/{table.seats} booked ·{" "}
                  {table.freeSeats <= 0 ? "Full" : freeLabel(table.freeSeats)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
