import React from "react";
import { AlertTriangle, Clock, Phone, Users } from "lucide-react";
import { HikeRoute } from "./HikeDetails";
import { peopleLabel } from "../../utils/bookingFormat";
import { activeHikeStatus, formatShortHikeDateTime, lateLabel } from "../../utils/hikeFormat";

//The state is always written in the badge, so it never depends on the colour alone
const STATUS_STYLES = {
  "in-progress": {
    card: "bg-white border-slate-200",
    badge: "bg-emerald-100 text-emerald-800",
    label: "In progress",
  },
  late: {
    card: "bg-amber-50 border-amber-300 border-l-8 border-l-amber-500",
    badge: "bg-amber-200 text-amber-900",
    label: "Late",
    Icon: Clock,
  },
  missing: {
    card: "bg-red-50 border-red-600 border-2 border-l-8 shadow-md",
    badge: "bg-red-700 text-white text-sm uppercase tracking-wide",
    label: "Missing",
    Icon: AlertTriangle,
  },
};

//One hike in progress, for the staff (MH-21). `updatedAt` is when the list was read.
export default function ActiveHikeCard({ hike, updatedAt }) {
  const status = activeHikeStatus(hike);
  const { card, badge, label, Icon } = STATUS_STYLES[status];
  const { hiker } = hike;

  return (
    <li data-testid={`active-hike-${hike.id}`} className={`rounded-2xl border px-4 py-3 sm:px-5 ${card}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900 break-words">
            {hiker.firstName} {hiker.lastName}
          </h2>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="w-4 h-4" aria-hidden="true" />
              {hiker.phone ? (
                <a href={`tel:${hiker.phone}`} className="font-medium underline hover:text-emerald-800">
                  {hiker.phone}
                </a>
              ) : (
                "Phone not given"
              )}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-4 h-4" aria-hidden="true" />
              {hike.partySize == null ? "Party size not given" : peopleLabel(hike.partySize)}
            </span>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full ${badge}`}
        >
          {Icon && <Icon className="w-4 h-4" aria-hidden="true" />}
          {status === "in-progress" ? label : `${label} · ${lateLabel(hike, updatedAt)}`}
        </span>
      </div>

      <p className="mt-2 font-semibold text-slate-900 break-words">{hike.destination}</p>
      <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-slate-700">
        <span>Departure {formatShortHikeDateTime(hike.departureAt)}</span>
        <span className="font-semibold">
          Expected return {formatShortHikeDateTime(hike.expectedReturnAt)}
        </span>
      </p>

      {/* The browser keeps it open or closed when the list refreshes */}
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer w-fit font-medium text-emerald-800 hover:underline">
          Route and passage points
        </summary>
        <dl className="mt-3 grid gap-4">
          <HikeRoute hike={hike} />
        </dl>
      </details>
    </li>
  );
}
