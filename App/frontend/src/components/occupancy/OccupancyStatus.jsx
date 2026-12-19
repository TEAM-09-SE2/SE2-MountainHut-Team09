//Shared pieces that show how full a slot or a table is: the colours of each status,
//the status badge with its text and the bar of the booked seats.
import React from "react";
import { STATUS, STATUS_LABELS, ratio } from "../../utils/occupancy";

//Colours of each status. The status is always written too: colour is never the only sign.
export const STATUS_STYLES = {
  [STATUS.AVAILABLE]: {
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
    bar: "bg-emerald-600",
    surface: "bg-white border-slate-200",
  },
  [STATUS.ALMOST_FULL]: {
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    bar: "bg-amber-500",
    surface: "bg-white border-slate-200",
  },
  [STATUS.FULL]: {
    badge: "bg-amber-100 text-amber-900 border-amber-300",
    bar: "bg-amber-600",
    surface: "bg-amber-50 border-amber-300",
  },
  [STATUS.CONCLUDED]: {
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    bar: "bg-slate-400",
    surface: "bg-slate-50 border-slate-200",
  },
};

export function StatusBadge({ status, className = "" }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${STATUS_STYLES[status].badge} ${className}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

//Booked share of the seats; the numbers next to it carry the meaning, so the bar is decorative
export function OccupancyBar({ booked, total, status, className = "" }) {
  const width = `${Math.round(ratio(booked, total) * 100)}%`;
  return (
    <div className={`h-1.5 w-full rounded-full bg-slate-200 overflow-hidden ${className}`} aria-hidden="true">
      <div className={`h-full rounded-full ${STATUS_STYLES[status].bar}`} style={{ width }} />
    </div>
  );
}
