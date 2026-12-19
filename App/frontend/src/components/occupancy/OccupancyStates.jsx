//The states of the occupancy page other than the data: the loading skeleton, the message when
//the period has no slots, and the error box with the action that can fix it.
import React from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CalendarX2, RefreshCcw } from "lucide-react";
import { describeOccupancyError } from "./occupancyErrors";

//First load of a period: grey blocks where the numbers will be
export function OccupancySkeleton() {
  return (
    <div role="status" aria-live="polite" className="animate-pulse">
      <span className="sr-only">Loading the occupancy…</span>
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3" aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => (
          <div key={i} className="h-24 rounded-lg bg-slate-200/70" />
        ))}
      </div>
    </div>
  );
}

//No slot in the period: say so, and point to where slots are defined
export function OccupancyEmpty({ isDay }) {
  return (
    <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
      <CalendarX2 className="w-8 h-8 mx-auto text-slate-400" aria-hidden="true" />
      <p className="mt-3 font-semibold text-slate-800">
        {isDay ? "No slots on this day." : "No slots in this week."}
      </p>
      <p className="mt-1 text-sm text-slate-600">
        Choose another {isDay ? "day" : "week"} or define the slots in{" "}
        <Link to="/staff/slots" className="font-semibold text-emerald-700 hover:underline">
          Time slots
        </Link>
        .
      </p>
    </div>
  );
}

const actionButton =
  "cursor-pointer inline-flex items-center gap-2 py-2 px-4 rounded-lg bg-red-700 hover:bg-red-800 text-white text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2";

//A failed read: never the old numbers, only the reason and what to do next
export function OccupancyError({ error, onRetry, onToday }) {
  const { message, retry, login, changePassword, today } = describeOccupancyError(error);
  return (
    <div role="alert" className="bg-red-50 border border-red-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="flex items-start gap-3 flex-1">
        <AlertCircle className="w-5 h-5 text-red-700 flex-shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="font-semibold text-red-900">We could not load the occupancy.</p>
          <p className="text-sm text-red-800 mt-0.5">{message}</p>
        </div>
      </div>
      {retry && (
        <button type="button" onClick={onRetry} className={actionButton}>
          <RefreshCcw className="w-4 h-4" aria-hidden="true" />
          Retry
        </button>
      )}
      {today && (
        <button type="button" onClick={onToday} className={actionButton}>
          Go to today
        </button>
      )}
      {login && (
        <Link to="/login" className={actionButton}>
          Log in again
        </Link>
      )}
      {changePassword && (
        <Link to="/change-password" className={actionButton}>
          Change password
        </Link>
      )}
    </div>
  );
}
