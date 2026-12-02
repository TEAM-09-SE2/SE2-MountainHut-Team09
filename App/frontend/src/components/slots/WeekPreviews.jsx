import React from "react";
import { Loader2, RefreshCcw, UtensilsCrossed } from "lucide-react";
import MenuMarkdown from "../menu/MenuMarkdown";
import FieldError from "./FieldError";
import { cardClass, plural } from "./copyWeekStyles";
import { isBooked, slotLabel } from "./copyWeekProblems";
import { formatTimeRange } from "../../utils/bookingFormat";
import { formatShortDay, formatWeekRange } from "../../utils/weeks";

//The two previews of the copy form: the week copied ("before") and the weeks filled ("after")
function PreviewState({ preview, onRetry, children }) {
  if (preview.state === "loading") {
    return (
      <div role="status" className="flex items-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading time slots...
      </div>
    );
  }
  if (preview.state === "error") {
    return (
      <div className="text-sm text-red-700">
        <p className="mb-2">Could not load the time slots.</p>
        <button
          type="button"
          onClick={onRetry}
          className="cursor-pointer inline-flex items-center gap-1.5 font-semibold text-red-800 hover:underline"
        >
          <RefreshCcw className="w-4 h-4" aria-hidden="true" /> Try again
        </button>
      </div>
    );
  }
  return preview.state === "success" ? children : null;
}

//Menu of a slot (MH-10/MH-11), closed by default: open it to read it.
//MenuMarkdown (from MH-10) shows bold, italic and lists, and never renders the text as HTML.
function MenuPreview({ menu, copied }) {
  return (
    <details className="group">
      <summary
        className={`cursor-pointer inline-flex items-center gap-1 text-xs font-semibold rounded px-1.5 py-0.5 ${
          copied ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
        }`}
      >
        <UtensilsCrossed className="w-3 h-3" aria-hidden="true" />
        Menu
      </summary>
      <MenuMarkdown
        menu={menu}
        className="mt-1.5 mb-1 p-3 bg-slate-50 border border-slate-200 rounded-lg text-left"
      />
    </details>
  );
}

//"Before": the week that is copied, day by day, with the menu of each slot
export function SourcePreview({ preview, slotCount, menuCount, copyMenus, onRetry }) {
  const days = preview.weeks[0]?.days ?? [];
  let menuNote = "No time slot of this week has a menu.";
  if (menuCount > 0) {
    menuNote = copyMenus
      ? "The menus will be copied with their time slots."
      : "The menus are not copied: tick “Copy the menus too” to copy them.";
  }
  return (
    <section aria-labelledby="repeat-source-title" className={cardClass}>
      <h4 id="repeat-source-title" className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
        Copied from
      </h4>
      <PreviewState preview={preview} onRetry={onRetry}>
        <p className="text-sm text-slate-600 mb-2">
          {plural(slotCount, "time slot", "time slots")} · {menuCount} with a menu
        </p>
        <ul className="space-y-1.5 text-sm">
          {days.map(({ date, slots }) => (
            <li key={date} className="flex justify-between gap-3">
              <span className="font-medium text-slate-700">{formatShortDay(date)}</span>
              {slots.length === 0 ? (
                <span className="text-slate-600">–</span>
              ) : (
                <ul className="text-right text-slate-600 space-y-1 min-w-0">
                  {slots.map((slot) => (
                    <li key={slot.id}>
                      {formatTimeRange(slot.startAt, slot.endAt)}
                      {slot.menu && <MenuPreview menu={slot.menu} copied={copyMenus} />}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">{menuNote}</p>
      </PreviewState>
    </section>
  );
}

function WeekStatus({ slots }) {
  if (slots.length === 0) return <span className="text-xs font-semibold text-emerald-700">Empty</span>;
  if (slots.some(({ slot }) => isBooked(slot))) {
    return <span className="text-xs font-semibold text-red-700">Has bookings</span>;
  }
  return (
    <span className="text-xs font-semibold text-amber-700">
      {plural(slots.length, "slot", "slots")} will be replaced
    </span>
  );
}

//"After": what is in the weeks to fill now, and what happens to it
export function TargetPreview({ preview, onRetry, error, errorRef }) {
  return (
    <section aria-labelledby="repeat-target-title" className={cardClass}>
      <h4 id="repeat-target-title" className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
        Weeks to fill, now
      </h4>
      <PreviewState preview={preview} onRetry={onRetry}>
        <ul className="space-y-3 text-sm">
          {preview.weeks.map(({ monday, days }) => {
            const slots = days.flatMap(({ date, slots: daySlots }) => daySlots.map((slot) => ({ date, slot })));
            return (
              <li key={monday}>
                <div className="flex justify-between gap-3">
                  <span className="font-semibold text-slate-800">{formatWeekRange(monday)}</span>
                  <WeekStatus slots={slots} />
                </div>
                {slots.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-slate-600">
                    {slots.map(({ date, slot }) => (
                      <li key={slot.id} className={isBooked(slot) ? "text-red-700 font-medium" : undefined}>
                        {slotLabel(date, slot)}
                        {isBooked(slot) ? " · booked" : ""}
                        {slot.menu ? " · has a menu" : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </PreviewState>
      <FieldError id="repeat-target-error" alert ref={errorRef}>
        {error}
      </FieldError>
    </section>
  );
}
