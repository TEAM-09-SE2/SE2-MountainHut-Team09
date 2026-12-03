import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowRight } from "lucide-react";
import Checkbox from "../common/Checkbox";
import FieldError from "./FieldError";
import WeeksStepper from "./WeeksStepper";
import WeekNavigator, { DEFAULT_WEEKS_OFFERED } from "./WeekNavigator";
import { SourcePreview, TargetPreview } from "./WeekPreviews";
import { DoneStep, ReviewStep, StepIndicator } from "./CopyWeekSteps";
import { copyWeekErrorMessage } from "./copyWeekErrors";
import { findProblems, isBooked } from "./copyWeekProblems";
import { headingClass, primaryButton, secondaryButton } from "./copyWeekStyles";
import { useWeeksPreview } from "../../hooks/useWeeksPreview";
import { copyWeek } from "../../api";
import { todayAtHut } from "../../utils/bookingFormat";
import {
  MAX_COPY_WEEKS,
  addDays,
  consecutiveMondays,
  formatShortDay,
  formatWeekRange,
  mondayOf,
  targetIncludesSource,
} from "../../utils/weeks";

//MH-09, inside the slot capacity page: fill the week of the selected day (and optionally the
//following ones) with the time slots and tables of another week.
//Weeks offered as source: from 52 weeks before today to 52 after. The API puts no limit on the source week
//(its 12 is the number of weeks filled per request); since the week to fill is at most 52 weeks ahead, this range
//always contains the week before it, the same week one year earlier, and this week.
const SOURCE_WEEKS_AROUND_TODAY = 52;

//`date` is the day selected in the page: its week is the first one to fill.
//Content of the "Copy a week" tab of the slot capacity page.
//onCopied runs after a successful copy; onSelectDay selects another day in the page; onClose leaves the copy.
export default function RepeatWeekPanel({ date, onCopied, onSelectDay, onClose }) {
  const targetWeek = mondayOf(date);
  const thisMonday = mondayOf(todayAtHut());
  //The API fills only weeks that start after today: the first one is next week
  const firstFillableWeek = addDays(thisMonday, 7);
  //Last week offered by the "Week to fill" navigator of step 1
  const lastFillableWeek = addDays(firstFillableWeek, 7 * (DEFAULT_WEEKS_OFFERED - 1));
  const targetStarted = targetWeek < firstFillableWeek;

  const firstSourceWeek = addDays(thisMonday, -7 * SOURCE_WEEKS_AROUND_TODAY);
  const sourceWeekCount = 2 * SOURCE_WEEKS_AROUND_TODAY + 1;
  const sources = consecutiveMondays(firstSourceWeek, sourceWeekCount);
  //By default the week before the one to fill, the usual "same as last week"
  const defaultSource = () => {
    const previous = addDays(targetWeek, -7);
    return sources.includes(previous) ? previous : thisMonday;
  };

  const [step, setStep] = useState("choose"); // 'choose' | 'review' | 'done'
  const [sourceWeek, setSourceWeek] = useState(defaultSource);
  const [weeksInput, setWeeksInput] = useState("1");
  const [weeksLeft, setWeeksLeft] = useState(false); // the weeks field was left (blur) since its last change
  const [copyMenus, setCopyMenus] = useState(false);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState(null); // { field, message }
  const [result, setResult] = useState(null);

  const headingRef = useRef(null);
  const errorRef = useRef(null);

  const weeks = Number(weeksInput);
  const weeksValid = Number.isInteger(weeks) && weeks >= 1 && weeks <= MAX_COPY_WEEKS;
  const targetMondays = weeksValid ? consecutiveMondays(targetWeek, weeks) : [];

  const [sourcePreview, reloadSource, retrySource] = useWeeksPreview([sourceWeek], true);
  //The weeks to fill also need their bookings of every status: a cancelled booking blocks the copy too
  const [targetPreview, reloadTarget, retryTarget] = useWeeksPreview(targetMondays, !targetStarted && weeksValid, {
    withBookings: true,
  });

  //A day of another week was selected in the page: that week is now the one to fill
  useEffect(() => {
    setStep("choose");
    setApiError(null);
    setSourceWeek(defaultSource());
  }, [targetWeek]);

  //Move the focus to the title of each step. Not when the panel opens: the focus stays on the
  //"Copy a week" tab, as the WAI-ARIA tabs pattern expects
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (apiError) errorRef.current?.focus();
  }, [apiError]);

  const sourceSlots = sourcePreview.weeks[0]?.days.flatMap((day) => day.slots) ?? [];
  const slotCount = sourceSlots.length;
  const menuCount = sourceSlots.filter((slot) => slot.menu).length;
  //Copying menus makes sense only if the week to copy has at least one
  const noMenusToCopy = sourcePreview.state === "success" && menuCount === 0;

  //A week without menus was chosen after ticking the option: untick it, so the summary stays true
  useEffect(() => {
    if (noMenusToCopy) setCopyMenus(false);
  }, [noMenusToCopy]);
  const targetSlots = targetPreview.weeks.flatMap(({ days }) =>
    days.flatMap(({ date: day, slots }) => slots.map((slot) => ({ date: day, slot }))),
  );
  const bookedSlots = targetSlots.filter(({ slot }) => isBooked(slot));

  const { weeksError, sourceError, targetError, generalError, blockReason } = findProblems({
    weeksValid,
    weeksTyping: weeksInput.trim() === "" && !weeksLeft,
    sourceIncluded: weeksValid && targetIncludesSource(sourceWeek, targetWeek, weeks),
    sourceEmpty: sourcePreview.state === "success" && slotCount === 0,
    bookedSlots,
    apiError,
    targetStarted,
    previewFailed: sourcePreview.state === "error" || targetPreview.state === "error",
    loading: sourcePreview.state !== "success" || targetPreview.state !== "success",
  });
  const canReview = blockReason === null;

  let weeksHint = `Starting from this week · at most ${MAX_COPY_WEEKS} weeks at a time`;
  if (weeksValid) {
    const lastSunday = addDays(targetMondays.at(-1), 6);
    weeksHint = `From ${formatShortDay(targetWeek)} to ${formatShortDay(lastSunday)} ${lastSunday.slice(0, 4)} · at most ${MAX_COPY_WEEKS} weeks at a time`;
  }

  const changeSource = (value) => {
    setSourceWeek(value);
    setApiError(null);
  };
  const changeWeeks = (value) => {
    setWeeksInput(value);
    setWeeksLeft(false);
    setApiError(null);
  };

  const confirmCopy = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const response = await copyWeek({ sourceWeekStart: sourceWeek, targetWeekStart: targetWeek, weeks, copyMenus });
      setResult(response);
      setApiError(null);
      setStep("done");
      onCopied?.(response);
      //The filled weeks have changed on the server: the cached previews are out of date
      void reloadSource();
      void reloadTarget();
    } catch (error) {
      //Nothing was changed: go back to the choices, keep them and explain what to fix
      setStep("choose");
      setApiError(copyWeekErrorMessage(error));
      void reloadTarget();
    } finally {
      setSaving(false);
    }
  };

  //"Copy another week": the next week to fill is the one after the weeks just filled, so staff can go on
  //filling forward and don't copy again onto the same weeks. Changing the week to fill resets the choices.
  const copyAnotherWeek = () => {
    const nextWeek = addDays(targetMondays.at(-1), 7);
    setResult(null);
    //Back to the choices in any case: the page may keep the same week (e.g. unsaved slots the user wants to keep)
    setStep("choose");
    if (nextWeek <= lastFillableWeek) onSelectDay(nextWeek);
  };

  return (
    <div>
      <StepIndicator current={step} />

      {step === "choose" && (
        <div className="space-y-5">
          <div>
            <h3 ref={headingRef} tabIndex={-1} className={headingClass}>
              Fill the week of {formatWeekRange(targetWeek)}
            </h3>
            <p className="text-sm text-slate-500">
              Copy the time slots and tables of another week into this week. To fill another week, change it in
              step 1.
            </p>
          </div>

          {/* Depends only on the day selected in step 1: it disappears as soon as a day of a future week is chosen */}
          {targetStarted && (
            <div role="alert" className="flex flex-col sm:flex-row sm:items-center gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4">
              <AlertCircle className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
              <p className="text-sm flex-1">
                The selected day is in the week of {formatWeekRange(targetWeek)}, which has already started, so it
                cannot be filled by copying. Choose a week from {formatShortDay(firstFillableWeek)}{" "}
                {firstFillableWeek.slice(0, 4)} on.
              </p>
              <button
                type="button"
                onClick={() => onSelectDay(firstFillableWeek)}
                className="cursor-pointer text-sm font-semibold text-red-800 underline hover:no-underline flex-shrink-0"
              >
                Go to {formatWeekRange(firstFillableWeek)}
              </button>
            </div>
          )}

          {generalError && (
            <div
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 focus:outline-none focus:ring-2 focus:ring-red-400"
            >
              <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" aria-hidden="true" />
              <p className="text-sm">{generalError}</p>
            </div>
          )}

          <form
            className="space-y-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (canReview) setStep("review");
            }}
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                {/* 105 weeks are too many for a plain list: same navigator as step 1, arrows plus a list to jump */}
                <WeekNavigator
                  id="repeat-source-week"
                  label="Copy from the week"
                  labelClassName="block text-sm font-semibold text-slate-700 mb-1.5"
                  monday={sourceWeek}
                  firstMonday={firstSourceWeek}
                  count={sourceWeekCount}
                  thisMonday={thisMonday}
                  onChange={changeSource}
                  error={sourceError}
                  errorId="repeat-source-error"
                />
                <FieldError id="repeat-source-error" alert={apiError?.field === "source"} ref={apiError?.field === "source" ? errorRef : undefined}>
                  {sourceError}
                </FieldError>
              </div>

              <WeeksStepper
                value={weeksInput}
                onChange={changeWeeks}
                onBlur={() => setWeeksLeft(true)}
                error={weeksError}
                hint={weeksHint}
              />
            </div>

            {!targetStarted && (
              <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] items-start">
                <SourcePreview
                  preview={sourcePreview}
                  slotCount={slotCount}
                  menuCount={menuCount}
                  copyMenus={copyMenus}
                  onRetry={() => void retrySource()}
                />
                <ArrowRight className="hidden md:block w-5 h-5 text-slate-400 mt-8" aria-hidden="true" />
                <TargetPreview
                  preview={targetPreview}
                  onRetry={() => void retryTarget()}
                  error={targetError}
                  errorRef={apiError?.field === "target" ? errorRef : undefined}
                />
              </div>
            )}

            <div>
              <Checkbox
                id="repeat-copy-menus"
                label="Copy the menus too"
                checked={copyMenus}
                onChange={(event) => setCopyMenus(event.target.checked)}
                disabled={noMenusToCopy}
                describedBy={noMenusToCopy ? "repeat-copy-menus-hint" : undefined}
              />
              {/* Only when the option is disabled, to say why */}
              {noMenusToCopy && (
                <p id="repeat-copy-menus-hint" className="mt-1 ml-6 text-xs text-slate-500">
                  Not available: the week to copy from has no menus.
                </p>
              )}
            </div>

            <div className="flex flex-col items-stretch sm:items-end gap-2">
              <div className="flex flex-col-reverse sm:flex-row gap-3">
                <button type="button" onClick={onClose} className={secondaryButton}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canReview}
                  aria-describedby={blockReason ? "repeat-block-reason" : undefined}
                  className={primaryButton}
                >
                  Review and confirm
                </button>
              </div>
              {/* Always rendered: screen readers announce changes only in a live region that already exists */}
              <p id="repeat-block-reason" className="text-sm text-slate-500 min-h-5" aria-live="polite">
                {blockReason}
              </p>
            </div>
          </form>
        </div>
      )}

      {step === "review" && (
        <ReviewStep
          headingRef={headingRef}
          sourceWeek={sourceWeek}
          slotCount={slotCount}
          targetMondays={targetMondays}
          replacedCount={targetSlots.length}
          lostMenuCount={targetSlots.filter(({ slot }) => slot.menu).length}
          copyMenus={copyMenus}
          saving={saving}
          onBack={() => setStep("choose")}
          onConfirm={() => void confirmCopy()}
        />
      )}

      {step === "done" && result && (
        <DoneStep
          headingRef={headingRef}
          result={result}
          targetMondays={targetMondays}
          onClose={onClose}
          onAgain={copyAnotherWeek}
        />
      )}
    </div>
  );
}
