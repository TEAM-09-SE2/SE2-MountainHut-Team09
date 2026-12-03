import React from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, consecutiveMondays, formatWeekRange, groupWeeksByMonth, relativeWeekName } from "../../utils/weeks";

const arrowButton =
  "cursor-pointer w-11 h-11 flex items-center justify-center rounded-lg border border-slate-300 bg-white hover:border-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500";

//Weeks offered by default: about one year from the first one
export const DEFAULT_WEEKS_OFFERED = 52;

const defaultLabelClass = "block text-xs font-semibold text-slate-500 uppercase mb-1";

//‹ 14 – 20 Dec 2026 (in 2 weeks) ›  The arrows move one week; the menu in the middle jumps further.
//Only the `count` weeks from `firstMonday` on can be chosen (default: about one year), so a week that
//cannot be used is never offered. `error` marks the field as invalid and links it to the error with id `errorId`.
export default function WeekNavigator({
  id,
  label,
  monday,
  firstMonday,
  thisMonday,
  onChange,
  count = DEFAULT_WEEKS_OFFERED,
  error = null,
  errorId,
  labelClassName = defaultLabelClass,
}) {
  const weeks = consecutiveMondays(firstMonday, count);
  const lastMonday = weeks.at(-1);
  const valid = weeks.includes(monday);

  return (
    <div>
      <label htmlFor={id} className={labelClassName}>
        {label}
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Previous week"
          onClick={() => onChange(addDays(monday, -7))}
          disabled={!valid || monday <= firstMonday}
          className={arrowButton}
        >
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* A native select styled as the week name: accessible, and it lets staff jump to a far week */}
        <div className="relative flex-1 min-w-0 max-w-80">
          <select
            id={id}
            value={valid ? monday : ""}
            onChange={(event) => onChange(event.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={`cursor-pointer appearance-none w-full h-11 rounded-lg border bg-white pl-4 pr-9 text-center font-semibold text-emerald-800 hover:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
              error ? "border-red-400" : "border-slate-300"
            }`}
          >
            {!valid && (
              <option value="" disabled>
                Choose a week
              </option>
            )}
            {/* Grouped by month, so staff can look for "June last year" instead of counting rows */}
            {groupWeeksByMonth(weeks).map(({ month, weeks: monthWeeks }) => (
              <optgroup key={month} label={month}>
                {monthWeeks.map((week) => (
                  <option key={week} value={week}>
                    {formatWeekRange(week)} ({relativeWeekName(week, thisMonday)})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
            aria-hidden="true"
          />
        </div>

        <button
          type="button"
          aria-label="Next week"
          onClick={() => onChange(valid ? addDays(monday, 7) : firstMonday)}
          disabled={valid && monday >= lastMonday}
          className={arrowButton}
        >
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
