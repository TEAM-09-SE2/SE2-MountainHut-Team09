import React from "react";
import { CheckCircle2, Clock, Flag, MapPin, XCircle } from "lucide-react";
import { formatHikeDateTime, hikeStatus } from "../../utils/hikeFormat";

//Route and passage points, to be placed inside a <dl>
export function HikeRoute({ hike }) {
  const points = hike.passagePoints ?? [];

  return (
    <>
      <div>
        <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase mb-1">
          Route
        </dt>
        <dd className="text-slate-800 whitespace-pre-line break-words">{hike.route}</dd>
      </div>

      <div>
        <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase mb-1">
          Passage points
        </dt>
        <dd>
          {points.length === 0 ? (
            <span className="text-slate-500">No passage points</span>
          ) : (
            <ol className="space-y-1">
              {points.map((point, index) => (
                <li key={`${index}-${point}`} className="flex items-start gap-2 text-slate-800">
                  <span className="inline-flex items-center justify-center w-5 h-5 shrink-0 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                    {index + 1}
                  </span>
                  <span className="break-words">{point}</span>
                </li>
              ))}
            </ol>
          )}
        </dd>
      </div>
    </>
  );
}

//Route, passage points and times of a registered hike (confirmation page and "My hikes")
export default function HikeDetails({ hike }) {
  const status = hikeStatus(hike);

  return (
    <dl className="grid gap-4 text-sm">
      <HikeRoute hike={hike} />

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase mb-1 inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> Departure
          </dt>
          <dd className="text-slate-800">{formatHikeDateTime(hike.departureAt)}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase mb-1 inline-flex items-center gap-1">
            <Flag className="w-3.5 h-3.5" aria-hidden="true" /> Expected return
          </dt>
          <dd className="text-slate-800">{formatHikeDateTime(hike.expectedReturnAt)}</dd>
        </div>
      </div>

      {(hike.createdAt || hike.completedAt) && (
        <div className="flex flex-wrap gap-x-6 gap-y-1.5">
          {hike.createdAt && (
            <div>
              <dt className="sr-only">Registered</dt>
              <dd className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" /> Registered on{" "}
                {formatHikeDateTime(hike.createdAt)}
              </dd>
            </div>
          )}
          {hike.completedAt && (
            <div>
              <dt className="sr-only">{status === "cancelled" ? "Cancelled at" : "Completed at"}</dt>
              <dd className="inline-flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                {status === "cancelled" ? (
                  <XCircle className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                )}
                {status === "cancelled" ? "Cancelled on " : "Completed on "}
                {formatHikeDateTime(hike.completedAt)}
              </dd>
            </div>
          )}
        </div>
      )}
    </dl>
  );
}