//Week view for wide screens: a table with one column per day and one row per start time,
//where each cell holds the slots that start at that time on that day.
import React from "react";
import { formatShortDay } from "../../utils/weeks";
import SlotOccupancyButton from "./SlotOccupancyButton";

//Weeks that repeat the same slots line up by time. A time with no slot on a day shows "No slot".
//When the slots of a row end at different times, the header cannot show one end time,
//so each cell shows its own time range.
export default function WeekOccupancyGrid({ grid, today, selectedId, statusOf, onSelect }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed border-separate border-spacing-1.5 min-w-[56rem]">
        <caption className="sr-only">
          Booked and free seats of each slot of the week, by day and start time
        </caption>
        <thead>
          <tr>
            <th scope="col" className="w-28 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 px-1">
              Slot
            </th>
            {grid.days.map((day) => (
              <th
                key={day}
                scope="col"
                className={`text-left text-xs font-semibold px-1 ${
                  day === today ? "text-emerald-800" : "text-slate-600"
                }`}
              >
                {formatShortDay(day)}
                {day === today && " · today"}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.rows.map((row) => (
            <tr key={row.time}>
              <th scope="row" className="align-top text-left px-1 pt-2">
                <span className="block text-sm font-bold text-slate-900">{row.time}</span>
                {row.endTimes.length === 1 && (
                  <span className="block text-xs text-slate-500">until {row.endTimes[0]}</span>
                )}
              </th>
              {grid.days.map((day) => {
                const slots = row.cells[day];
                return (
                  <td key={day} className="align-top">
                    {slots ? (
                      <div className="space-y-1.5">
                        {slots.map((slot) => (
                          <SlotOccupancyButton
                            key={slot.id}
                            slot={slot}
                            status={statusOf(slot)}
                            selected={slot.id === selectedId}
                            showTime={row.endTimes.length > 1}
                            onSelect={onSelect}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="h-full min-h-20 rounded-lg border border-dashed border-slate-200 flex flex-col items-center justify-center text-xs text-slate-400">
                        <span aria-hidden="true">—</span>
                        <span>No slot</span>
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
