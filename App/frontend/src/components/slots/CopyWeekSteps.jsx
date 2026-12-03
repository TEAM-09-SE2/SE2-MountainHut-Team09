import React from "react";
import { AlertTriangle, CalendarRange, Check, CheckCircle2, ChevronRight, Loader2 } from "lucide-react";
import { headingClass, plural, primaryButton, secondaryButton } from "./copyWeekStyles";
import { formatWeekRange } from "../../utils/weeks";

//Progress, "Check and confirm" and result of the copy
const STEPS = [
  { id: "choose", label: "Choose" },
  { id: "review", label: "Check" },
  { id: "done", label: "Done" },
];

//Progress of the panel. Labels only, no numbers: the page around it already numbers its own steps 1-2-3
export function StepIndicator({ current }) {
  const currentIndex = STEPS.findIndex((step) => step.id === current);
  return (
    <ol className="flex items-center gap-1 text-xs font-semibold mb-5" aria-label="Progress of the copy">
      {STEPS.map((step, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;
        let pill = "text-slate-500";
        if (active) pill = "bg-emerald-700 text-white";
        else if (done) pill = "text-emerald-700";
        return (
          <li key={step.id} className="flex items-center gap-1" aria-current={active ? "step" : undefined}>
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${pill}`}>
              {done && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
              {step.label}
            </span>
            {index < STEPS.length - 1 && <ChevronRight className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}

export function ReviewStep({
  headingRef,
  sourceWeek,
  slotCount,
  targetMondays,
  replacedCount,
  lostMenuCount,
  copyMenus,
  saving,
  onBack,
  onConfirm,
}) {
  return (
    <div className="space-y-5">
      <h3 ref={headingRef} tabIndex={-1} className={headingClass}>
        Check and confirm
      </h3>
      <dl className="grid gap-5 sm:grid-cols-2">
        <div>
          <dt className="text-sm font-semibold text-slate-500 mb-1">Copied from</dt>
          <dd className="font-semibold text-slate-900">
            {formatWeekRange(sourceWeek)} · {plural(slotCount, "time slot", "time slots")}
          </dd>
        </div>
        <div>
          <dt className="text-sm font-semibold text-slate-500 mb-1">
            {targetMondays.length === 1 ? "Week to fill" : `Weeks to fill (${targetMondays.length})`}
          </dt>
          <dd>
            <ul className="space-y-1 font-semibold text-slate-900">
              {targetMondays.map((monday) => (
                <li key={monday}>{formatWeekRange(monday)}</li>
              ))}
            </ul>
          </dd>
        </div>
      </dl>

      <ul className="text-sm text-slate-700 space-y-1.5 list-disc pl-5">
        <li>Same days, local times and tables. Bookings are never copied.</li>
        <li>{copyMenus ? "The menus are copied too." : "The menus are not copied: set them for each slot."}</li>
        <li>
          {replacedCount === 0
            ? "The weeks to fill are empty: nothing is replaced."
            : `${plural(replacedCount, "existing time slot", "existing time slots")} in the weeks to fill will be replaced.`}
        </li>
        {lostMenuCount > 0 && (
          <li className="text-amber-800">
            {plural(lostMenuCount, "menu", "menus")} of the replaced time slots will be deleted with them.
          </li>
        )}
      </ul>

      <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4">
        <AlertTriangle className="w-5 h-5 mt-0.5 flex-shrink-0" aria-hidden="true" />
        <p className="text-sm">
          <strong className="font-semibold">This cannot be undone.</strong> The replaced time slots, their tables
          and their menus are deleted for good.
        </p>
      </div>

      <div className="flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
        <button type="button" onClick={onBack} disabled={saving} className={secondaryButton}>
          Back to choices
        </button>
        <button type="button" onClick={onConfirm} disabled={saving} className={primaryButton}>
          {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          {saving ? "Copying..." : "Confirm copy"}
        </button>
      </div>
    </div>
  );
}

export function DoneStep({ headingRef, result, targetMondays, onClose, onAgain }) {
  const replaced =
    result.replacedSlots === 0
      ? "No existing slot was replaced."
      : result.replacedSlots === 1
        ? "1 existing slot was replaced."
        : `${result.replacedSlots} existing slots were replaced.`;
  return (
    <div className="space-y-4">
      <h3 ref={headingRef} tabIndex={-1} className={`${headingClass} flex items-center gap-2`}>
        <CheckCircle2 className="w-6 h-6 text-emerald-600" aria-hidden="true" />
        Week filled
      </h3>
      <output className="block space-y-3">
        <p className="text-slate-800">
          {plural(result.createdSlots.length, "time slot", "time slots")} created in{" "}
          {plural(targetMondays.length, "week", "weeks")}. {replaced}
        </p>
        <ul className="text-sm text-slate-700 space-y-1">
          {targetMondays.map((monday) => (
            <li key={monday} className="flex items-center gap-2">
              <CalendarRange className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              {formatWeekRange(monday)}
            </li>
          ))}
        </ul>
        <p className="text-sm text-slate-500">
          The new time slots can still be changed one by one, in “Edit a day”.
        </p>
      </output>
      <div className="flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
        {/* Back to the choices, with the week after the ones just filled as the next week to fill */}
        <button type="button" onClick={onAgain} className={secondaryButton}>
          Copy another week
        </button>
        <button type="button" onClick={onClose} className={primaryButton}>
          Edit the days of this week
        </button>
      </div>
    </div>
  );
}
