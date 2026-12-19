import React from "react";
import { peopleLabel } from "../../utils/bookingFormat";
import { activeHikeStatus } from "../../utils/hikeFormat";

const NEUTRAL = "bg-slate-200 text-slate-700";

//The totals of the active hikes (MH-21). A missing hike is not counted among the late ones.
export default function ActiveHikesSummary({ hikes }) {
  const late = hikes.filter((hike) => activeHikeStatus(hike) === "late").length;
  const missing = hikes.filter((hike) => activeHikeStatus(hike) === "missing").length;
  //Without a party size at least the hiker is out
  const people = hikes.reduce((total, hike) => total + (hike.partySize ?? 1), 0);
  const isMinimum = hikes.some((hike) => hike.partySize == null);

  const totals = [
    {
      text: `${hikes.length} active ${hikes.length === 1 ? "hike" : "hikes"}`,
      className: "bg-emerald-100 text-emerald-800",
    },
    {
      text: `${isMinimum ? "At least " : ""}${peopleLabel(people)} out`,
      className: "bg-emerald-100 text-emerald-800",
    },
    { text: `${late} late`, className: late ? "bg-amber-200 text-amber-900" : NEUTRAL },
    { text: `${missing} missing`, className: missing ? "bg-red-700 text-white" : NEUTRAL },
  ];

  return (
    <ul aria-label="Summary" className="mb-4 flex flex-wrap gap-2">
      {totals.map(({ text, className }) => (
        <li key={text} className={`rounded-full px-3 py-1 text-sm font-semibold ${className}`}>
          {text}
        </li>
      ))}
    </ul>
  );
}
