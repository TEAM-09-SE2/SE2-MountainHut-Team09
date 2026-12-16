//Day view: one card per slot of the day, with its numbers, its status, the bar of each table
//and a link to the bookings of that slot.
import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { formatTimeRange } from "../../utils/bookingFormat";
import {
  STATUS,
  bookingsLabel,
  bookingsLink,
  freeLabel,
  seatsLabel,
} from "../../utils/occupancy";
import { OccupancyBar, STATUS_STYLES, StatusBadge } from "./OccupancyStatus";

//One card per slot: the numbers, the status and the bar of each table
function SlotCard({ slot, date, status }) {
  const concluded = status === STATUS.CONCLUDED;
  return (
    <li
      aria-labelledby={`occupancy-slot-${slot.id}`}
      className={`rounded-2xl border p-4 sm:p-5 ${STATUS_STYLES[status].surface}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 id={`occupancy-slot-${slot.id}`} className="text-base font-bold text-slate-900">
          {formatTimeRange(slot.startAt, slot.endAt)}
        </h3>
        <StatusBadge status={status} />
      </div>

      <p className="mt-3">
        <span className={`text-3xl font-extrabold ${concluded ? "text-slate-600" : "text-slate-900"}`}>
          {slot.bookedSeats}
        </span>{" "}
        <span className="text-sm text-slate-600">/ {seatsLabel(slot.totalSeats)} booked</span>
      </p>
      <OccupancyBar booked={slot.bookedSeats} total={slot.totalSeats} status={status} className="my-2" />
      <p className="text-sm text-slate-600">
        {freeLabel(slot.freeSeats)} · {bookingsLabel(slot.reservationCount)}
      </p>

      <h4 className="mt-4 mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Tables</h4>
      {slot.tables.length === 0 ? (
        <p className="text-sm text-slate-500">This slot has no tables.</p>
      ) : (
        <ul className="space-y-2">
          {slot.tables.map((table) => {
            const full = table.freeSeats <= 0;
            const tableStatus = concluded ? STATUS.CONCLUDED : full ? STATUS.FULL : STATUS.AVAILABLE;
            return (
              <li key={table.tableNumber} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2 text-sm">
                <span className="text-slate-700">Table {table.tableNumber}</span>
                <OccupancyBar booked={table.bookedSeats} total={table.seats} status={tableStatus} />
                <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                  {table.bookedSeats}/{table.seats}
                  {full && " · Full"}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <Link
        to={bookingsLink(date, slot.id)}
        className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
      >
        Bookings of this slot
        <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
      </Link>
    </li>
  );
}

//The single day: one card per slot, stacked on small screens
export default function DayOccupancyView({ date, slots, statusOf }) {
  const { booked, capacity } = slots.reduce(
    (total, slot) => ({ booked: total.booked + slot.bookedSeats, capacity: total.capacity + slot.totalSeats }),
    { booked: 0, capacity: 0 },
  );

  return (
    <>
      <section aria-labelledby="occupancy-day-total" className="mb-4 rounded-2xl border border-slate-100 bg-white p-4">
        <h2 id="occupancy-day-total" className="font-bold">Daily total</h2>
        <p className="text-sm text-slate-600">{seatsLabel(booked)} booked out of {capacity}</p>
      </section>
      <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" aria-label="Slots of the day">
        {slots.map((slot) => (
          <SlotCard key={slot.id} slot={slot} date={date} status={statusOf(slot)} />
        ))}
      </ul>
    </>
  );
}
