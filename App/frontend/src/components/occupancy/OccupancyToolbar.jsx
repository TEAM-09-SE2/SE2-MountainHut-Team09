//Toolbar of the occupancy page: Day / Week switch, arrows to the previous and next period,
//the period name, the Today button, the time of the last read and the Refresh button.
import React from "react";
import { ChevronLeft, ChevronRight, RefreshCcw } from "lucide-react";
import { VIEWS } from "../../utils/occupancy";

const switchButton = (active) =>
  `cursor-pointer px-4 py-2 text-sm font-semibold rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
    active ? "bg-emerald-700 text-white shadow-xs" : "text-slate-700 hover:bg-white"
  }`;

const arrowButton =
  "cursor-pointer w-10 h-10 flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:border-emerald-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500";

const plainButton =
  "cursor-pointer inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:border-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500";

//Day / Week switch, ‹ period ›, Today, time of the last read and Refresh
export default function OccupancyToolbar({
  view,
  label,
  isCurrentPeriod,
  loading,
  readAtLabel,
  onViewChange,
  onPrevious,
  onNext,
  onToday,
  onRefresh,
}) {
  const unit = view === VIEWS.DAY ? "day" : "week";

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-3 sm:p-4 mb-6 flex flex-wrap items-center gap-3">
      <div role="group" aria-label="Period to show" className="inline-flex p-1 rounded-lg bg-slate-100">
        <button
          type="button"
          aria-pressed={view === VIEWS.DAY}
          onClick={() => onViewChange(VIEWS.DAY)}
          className={switchButton(view === VIEWS.DAY)}
        >
          Day
        </button>
        <button
          type="button"
          aria-pressed={view === VIEWS.WEEK}
          onClick={() => onViewChange(VIEWS.WEEK)}
          className={switchButton(view === VIEWS.WEEK)}
        >
          Week
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Previous ${unit}`} onClick={onPrevious} className={arrowButton}>
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <h2
          id="occupancy-period"
          aria-live="polite"
          className="min-w-44 text-center text-base font-bold text-emerald-800"
        >
          {label}
        </h2>
        <button type="button" aria-label={`Next ${unit}`} onClick={onNext} className={arrowButton}>
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <button type="button" onClick={onToday} disabled={isCurrentPeriod} className={plainButton}>
        Today
      </button>

      <div className="flex items-center gap-3 sm:ml-auto">
        <p className="text-xs text-slate-500" aria-live="polite">
          {loading ? "Reading the numbers…" : readAtLabel && `Updated at ${readAtLabel}`}
        </p>
        <button type="button" onClick={onRefresh} disabled={loading} className={plainButton}>
          <RefreshCcw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </div>
    </div>
  );
}
