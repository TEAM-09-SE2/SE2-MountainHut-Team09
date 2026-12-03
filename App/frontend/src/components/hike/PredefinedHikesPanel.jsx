import React from "react";
import { AlertCircle, Loader2, RefreshCcw, Route } from "lucide-react";

//The proposed hikes. Choosing one fills the form with an editable copy; the list itself never changes.
//Loading, error and empty states all leave the form usable, so the hiker can always type the hike in.
export default function PredefinedHikesPanel({ status, hikes, error, onRetry, onUse, disabled }) {
  return (
    <section
      aria-labelledby="predefined-hikes-title"
      className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs"
    >
      <h2 id="predefined-hikes-title" className="text-base font-bold text-slate-900">
        Start from a proposed hike
      </h2>
      <p className="text-sm text-slate-600 mt-1 mb-4">
        Choosing one fills in the form: you can change every detail before registering. The proposed
        hike stays as it is.
      </p>

      {status === "loading" && (
        <p role="status" className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading proposed hikes…
        </p>
      )}

      {status === "error" && (
        <div role="alert" className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-900">
          <p className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error} You can still enter your hike yourself.</span>
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer mt-2 inline-flex items-center gap-1.5 font-medium hover:underline"
          >
            <RefreshCcw className="w-4 h-4" aria-hidden="true" /> Retry
          </button>
        </div>
      )}

      {status === "ready" && hikes.length === 0 && (
        <p className="text-sm text-slate-500">
          No proposed hikes are available right now. Enter your hike in the form.
        </p>
      )}

      {status === "ready" && hikes.length > 0 && (
        <ul className="space-y-3">
          {hikes.map((hike) => {
            const points = hike.passagePoints ?? [];
            return (
              <li
                key={hike.id}
                data-testid={`predefined-hike-${hike.id}`}
                className="rounded-xl border border-slate-200 p-4"
              >
                <p className="font-semibold text-slate-900 flex items-center gap-2">
                  <Route className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  {hike.destination}
                </p>
                <p className="text-sm text-slate-600 mt-1 break-words">{hike.route}</p>
                <p className="text-xs text-slate-500 mt-1">
                  {points.length === 0
                    ? "No passage points"
                    : `Passage points: ${points.join(" → ")}`}
                </p>
                <button
                  type="button"
                  onClick={() => onUse(hike)}
                  disabled={disabled}
                  aria-label={`Use the hike to ${hike.destination}`}
                  className="cursor-pointer mt-3 inline-flex items-center rounded-lg border border-emerald-600 px-3 py-1.5 text-sm font-medium text-emerald-800 hover:bg-emerald-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Use this hike
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
