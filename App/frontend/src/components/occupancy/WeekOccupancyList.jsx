//Week view for small screens: the days of the week one under the other, each with its slots.
import React from "react";
import { formatShortDay } from "../../utils/weeks";
import SlotOccupancyButton from "./SlotOccupancyButton";

export default function WeekOccupancyList({ days, today, selectedId, statusOf, onSelect }) {
  return (
    <ol className="space-y-4">
      {days.map(({ day, slots }) => (
        <li key={day}>
          <h3 className={`text-sm font-bold mb-2 ${day === today ? "text-emerald-800" : "text-slate-700"}`}>
            {formatShortDay(day)}
            {day === today && " · today"}
          </h3>
          {slots.length === 0 ? (
            <p className="text-xs text-slate-500 rounded-lg border border-dashed border-slate-200 px-3 py-2">
              No slot on this day
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-2">
              {slots.map((slot) => (
                <li key={slot.id}>
                  <SlotOccupancyButton
                    slot={slot}
                    status={statusOf(slot)}
                    selected={slot.id === selectedId}
                    showTime
                    onSelect={onSelect}
                  />
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}
