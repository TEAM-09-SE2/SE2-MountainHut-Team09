//Occupancy page for staff (/staff/occupancy): shows the booked and free seats of every slot of a
//week or a day. It keeps the period and the selected slot in the URL, loads the data and puts
//together the toolbar, the week or day view and the slot detail. It only reads, it changes nothing.
import React, { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import Navbar from "../components/common/Navbar";
import BackToHomeLink from "../components/common/BackToHomeLink";
import OccupancyToolbar from "../components/occupancy/OccupancyToolbar";
import WeekOccupancyGrid from "../components/occupancy/WeekOccupancyGrid";
import WeekOccupancyList from "../components/occupancy/WeekOccupancyList";
import SlotOccupancyDetail from "../components/occupancy/SlotOccupancyDetail";
import DayOccupancyView from "../components/occupancy/DayOccupancyView";
import { slotSummary } from "../components/occupancy/SlotOccupancyButton";
import {
  OccupancyEmpty,
  OccupancyError,
  OccupancySkeleton,
} from "../components/occupancy/OccupancyStates";
import { useOccupancy } from "../hooks/useOccupancy";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { formatTime, todayAtHut } from "../utils/bookingFormat";
import {
  VIEWS,
  buildWeekGrid,
  groupByDay,
  isValidDay,
  parseView,
  periodLabel,
  periodOf,
  shiftDate,
  slotDay,
  slotStatus,
} from "../utils/occupancy";

//The period lives in the URL (?view=week|day&date=YYYY-MM-DD&slot=id), so it survives a reload
//and can be shared. A missing or invalid value falls back to the current week.
function useOccupancyParams() {
  const [params, setParams] = useSearchParams();
  const today = todayAtHut();
  const view = parseView(params.get("view"));
  const rawDate = params.get("date");
  const date = isValidDay(rawDate) ? rawDate : today;
  const slotParam = Number(params.get("slot"));
  const selectedId = Number.isInteger(slotParam) && slotParam > 0 ? slotParam : null;

  const update = useCallback(
    (next) => {
      const query = new URLSearchParams({ view: next.view, date: next.date });
      if (next.selectedId) query.set("slot", String(next.selectedId));
      setParams(query, { replace: true });
    },
    [setParams],
  );

  return { today, view, date, selectedId, update };
}

//Staff see the booked and free seats of every slot of a day or a week. Read only.
export default function StaffOccupancy() {
  const { today, view, date, selectedId, update } = useOccupancyParams();
  const { from, to } = periodOf(view, date);
  const { status, slots, error, readAt, reload } = useOccupancy(from, to);
  const wide = useMediaQuery("(min-width: 768px)");

  //Statuses are computed at the time of the read, like the numbers they describe
  const statusOf = useCallback((slot) => slotStatus(slot, readAt ?? Date.now()), [readAt]);

  const isDay = view === VIEWS.DAY;
  const loading = status === "loading";
  const daySlots = useMemo(
    () => (isDay && slots ? slots.filter((slot) => slotDay(slot) === date) : []),
    [isDay, slots, date],
  );
  const grid = useMemo(() => (!isDay && slots ? buildWeekGrid(slots, from) : null), [isDay, slots, from]);
  const selected = !isDay && slots ? slots.find((slot) => slot.id === selectedId) ?? null : null;
  const visibleSlots = isDay ? daySlots : slots ?? [];

  const go = (next) => update({ view, date, selectedId: null, ...next });
  const toggleSlot = (id) => update({ view, date, selectedId: id === selectedId ? null : id });
  const changeView = (nextView) => {
    if (nextView === view) return;
    //From the week to a day: the day of the selected slot, else today if it is in the week
    let nextDate = date;
    if (nextView === VIEWS.DAY) {
      if (selected) nextDate = slotDay(selected);
      else if (from <= today && today <= to) nextDate = today;
    }
    update({ view: nextView, date: nextDate, selectedId: null });
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
        <BackToHomeLink className="mb-6" />
        <h1 className="text-3xl font-extrabold tracking-tight mb-6">Slot occupancy</h1>

        <OccupancyToolbar
          view={view}
          label={periodLabel(view, date)}
          isCurrentPeriod={periodOf(view, today).from === from}
          loading={loading}
          readAtLabel={readAt ? formatTime(new Date(readAt).toISOString()) : null}
          onViewChange={changeView}
          onPrevious={() => go({ date: shiftDate(view, date, -1) })}
          onNext={() => go({ date: shiftDate(view, date, 1) })}
          onToday={() => go({ date: today })}
          onRefresh={reload}
        />

        {/* Announces the selected slot: the grid itself only says "pressed" */}
        <p className="sr-only" aria-live="polite">
          {selected ? `Selected slot. ${slotSummary(selected, statusOf(selected))}` : ""}
        </p>

        {status === "error" && (
          <OccupancyError error={error} onRetry={reload} onToday={() => go({ view: VIEWS.WEEK, date: today })} />
        )}

        {loading && !slots && <OccupancySkeleton />}

        {slots && (
          <div
            aria-busy={loading}
            className={`transition-opacity ${loading ? "opacity-50 pointer-events-none" : ""}`}
          >
            {visibleSlots.length === 0 ? (
              <OccupancyEmpty isDay={isDay} />
            ) : isDay ? (
              <DayOccupancyView date={date} slots={daySlots} statusOf={statusOf} />
            ) : (
              <section aria-labelledby="occupancy-period" className="bg-white rounded-2xl border border-slate-100 shadow-xs p-3 sm:p-4">
                {wide ? (
                  <WeekOccupancyGrid
                    grid={grid}
                    today={today}
                    selectedId={selectedId}
                    statusOf={statusOf}
                    onSelect={toggleSlot}
                  />
                ) : (
                  <WeekOccupancyList
                    days={groupByDay(visibleSlots, grid.days)}
                    today={today}
                    selectedId={selectedId}
                    statusOf={statusOf}
                    onSelect={toggleSlot}
                  />
                )}
                {!selected && <p className="mt-3 px-1 text-sm text-slate-500">Select a slot to see its tables.</p>}
              </section>
            )}

            {selected && (
              <SlotOccupancyDetail
                slot={selected}
                status={statusOf(selected)}
                onClose={() => toggleSlot(selected.id)}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
