import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  CalendarSearch,
  CheckCircle2,
  Clock,
  History,
  Info,
  Loader2,
  Lock,
  RefreshCcw,
  Save,
  Trash2,
  Undo2,
  UtensilsCrossed,
} from "lucide-react";
import Navbar from "../components/common/Navbar";
import BackToHomeLink from "../components/common/BackToHomeLink";
import ConfirmDialog from "../components/common/ConfirmDialog";
import MenuEditor from "../components/menu/MenuEditor";
import MenuMarkdown from "../components/menu/MenuMarkdown";
import PreviousMenusDialog, {
  lastUsedLabel,
} from "../components/menu/PreviousMenusDialog";
import { describeMenuError } from "../components/menu/menuErrors";
import { fetchSlotsByDate } from "../services/reservationApi";
import { fetchSlotWithMenu, saveSlotMenu } from "../services/menuApi";
import {
  formatLongDate,
  formatTime,
  formatTimeRange,
  todayAtHut,
} from "../utils/bookingFormat";
import {
  MAX_MENU_LENGTH,
  menuLength,
  normalizeMenu,
} from "../utils/menuFormat";

//A real calendar day in the YYYY-MM-DD format of the date input. The year must be plausible:
//while a year is typed, the date input reports 0002, 0020 and 0202 before 2026.
const isValidDate = (value) => {
  if (!/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(value ?? "")) return false;
  const time = Date.parse(`${value}T12:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
};

//A typed date is applied once the field has been still for a moment, so typing "30" in the day
//does not load the 3rd first (and does not ask about unsaved changes after the first digit)
const DATE_SETTLE_MS = 600;

//Noon UTC is the same calendar day at the hut, in winter and in summer
const formatDay = (date) => formatLongDate(`${date}T12:00:00Z`);

const formatCount = (count) => count.toLocaleString("en-GB");

//The browser timer that marks a slot as started never waits longer than this, then checks again
const MAX_TIMER_WAIT = 60 * 60 * 1000;

const inputClass =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100";

//MH-10: staff write the menu of each slot of a day, reusing a previous menu if they want.
//A menu can be set, changed or removed only until its slot starts; a change affects only that slot.
export default function StaffMenus() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [initialDate] = useState(() =>
    isValidDate(searchParams.get("date"))
      ? searchParams.get("date")
      : todayAtHut(),
  );
  const [initialSlotId] = useState(
    () => Number(searchParams.get("slot")) || null,
  );

  const [date, setDate] = useState(initialDate);
  //What the date field shows; it becomes `date` once it is a complete, settled day
  const [dateInput, setDateInput] = useState(initialDate);
  //The slots of the day, each with its saved menu (null when there is none)
  const [day, setDay] = useState({ status: "loading", slots: [] });
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState("");
  const [now, setNow] = useState(() => Date.now());
  //Slots the API said have started, even if the browser clock says otherwise
  const [startedIds, setStartedIds] = useState(() => new Set());
  const [busy, setBusy] = useState(null); //"save" | "remove"
  const [feedback, setFeedback] = useState(null);
  //The slot whose menu was copied into the editor, until it is saved
  const [copiedFrom, setCopiedFrom] = useState(null);
  //"previous" | "remove" | "discard" | { kind: "leave", next }
  const [dialog, setDialog] = useState(null);
  const [focusTarget, setFocusTarget] = useState(null);

  const navigate = useNavigate();
  const editorRef = useRef(null);
  const feedbackRef = useRef(null);
  const noticeRef = useRef(null);
  const dayRequest = useRef(0);
  const selectedSlotId = useRef(null);
  //The slot asked by the last load, so "Retry" after a failed load still opens it
  const requestedSlot = useRef(initialSlotId);
  const editorId = useId();
  const helpId = useId();
  const counterId = useId();
  const limitId = useId();
  const startedNoticeId = useId();

  const selected = day.slots.find((slot) => slot.id === selectedId) ?? null;
  const savedMenu = selected?.menu ?? null;
  const isStarted = (slot) =>
    startedIds.has(slot.id) || Date.parse(slot.startAt) <= now;
  const selectedStarted = selected ? isStarted(selected) : false;
  const normalizedDraft = normalizeMenu(draft);
  const dirty = selected !== null && normalizedDraft !== savedMenu;
  const length = menuLength(draft);
  const tooLong = length > MAX_MENU_LENGTH;
  const canSave =
    selected !== null &&
    !selectedStarted &&
    dirty &&
    !tooLong &&
    normalizedDraft !== null &&
    busy === null;

  //setSearchParams changes with every URL change: through a ref, syncUrl and loadDay stay the same
  //functions, so updating the URL never runs the first load again
  const setSearchParamsRef = useRef(setSearchParams);
  useEffect(() => {
    setSearchParamsRef.current = setSearchParams;
  }, [setSearchParams]);

  //The day and slot are kept in the URL, so a reload or a shared link opens the same menu
  const syncUrl = useCallback((targetDate, slotId) => {
    const params = { date: targetDate };
    if (slotId) params.slot = String(slotId);
    setSearchParamsRef.current(params, { replace: true });
  }, []);

  const showSlot = useCallback((slot) => {
    const slotId = slot?.id ?? null;
    selectedSlotId.current = slotId;
    setSelectedId(slotId);
    setDraft(slot?.menu ?? "");
    setFeedback(null);
    setCopiedFrom(null);
  }, []);

  //GET /slots?date= lists the slots of the day; GET /slots/:id gives the menu of each one
  const loadDay = useCallback(
    async (targetDate, preferredId) => {
      const requestId = ++dayRequest.current;
      requestedSlot.current = preferredId;
      selectedSlotId.current = null;
      setDay({ status: "loading", slots: [] });
      try {
        const list = (await fetchSlotsByDate(targetDate)) ?? [];
        const details = await Promise.all(
          list.map((slot) => fetchSlotWithMenu(slot.id)),
        );
        if (requestId !== dayRequest.current) return;
        const slots = details.map(({ id, startAt, endAt, menu }) => ({
          id,
          startAt,
          endAt,
          menu: menu ?? null,
        }));
        const current = Date.now();
        setNow(current);
        setDay({ status: "success", slots });
        //The slot asked in the URL, else the next one that has not started, else the first one
        const slot =
          slots.find((s) => s.id === preferredId) ??
          slots.find((s) => Date.parse(s.startAt) > current) ??
          slots[0] ??
          null;
        showSlot(slot);
        syncUrl(targetDate, slot?.id);
      } catch (err) {
        if (requestId !== dayRequest.current) return;
        setDay({ status: "error", slots: [], error: describeMenuError(err) });
        showSlot(null);
      }
    },
    [showSlot, syncUrl],
  );

  useEffect(() => {
    loadDay(initialDate, initialSlotId);
  }, [loadDay, initialDate, initialSlotId]);

  //A load still running when the page closes is ignored, so it can't rewrite the URL of the next page
  useEffect(
    () => () => {
      dayRequest.current += 1;
      selectedSlotId.current = null;
    },
    [],
  );

  //While the page stays open, a slot becomes read-only when it starts.
  //The wait is measured from the current time: `now` is only updated when a slot starts.
  useEffect(() => {
    const current = Date.now();
    const starts = day.slots.map((slot) => Date.parse(slot.startAt));
    if (starts.some((start) => start > now && start <= current)) {
      setNow(current);
      return undefined;
    }
    const upcoming = starts.filter((start) => start > current);
    if (upcoming.length === 0) return undefined;
    const wait = Math.min(Math.min(...upcoming) - current + 500, MAX_TIMER_WAIT);
    const timer = setTimeout(() => setNow(Date.now()), wait);
    return () => clearTimeout(timer);
  }, [day.slots, now]);

  //Closing or reloading the tab asks first when the menu has changes that can still be saved
  const unsaved = dirty && !selectedStarted;
  useEffect(() => {
    if (!unsaved) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  //Runs after a dialog has closed (and given the focus back to its button), so this focus wins
  useEffect(() => {
    if (!focusTarget) return;
    const refs = { editor: editorRef, feedback: feedbackRef, notice: noticeRef };
    refs[focusTarget].current?.focus();
    setFocusTarget(null);
  }, [focusTarget]);

  //Changing slot or day drops the text in the editor, so unsaved changes are confirmed first
  const guard = (next, cancel) => {
    if (dirty) setDialog({ kind: "leave", next, cancel });
    else next();
  };

  const changeDate = (value) => {
    if (busy || dialog || !isValidDate(value) || value === date) return;
    guard(
      () => {
        setDate(value);
        loadDay(value, null);
      },
      () => setDateInput(date),
    );
  };

  //The latest changeDate, for the timer below
  const changeDateRef = useRef(changeDate);
  useEffect(() => {
    changeDateRef.current = changeDate;
  });

  useEffect(() => {
    if (busy || dialog || dateInput === date || !isValidDate(dateInput)) return undefined;
    const timer = setTimeout(() => changeDateRef.current(dateInput), DATE_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [busy, dialog, dateInput, date]);

  //Leaving through a link of the app (navbar, "Back to home", ...) also asks first.
  //BrowserRouter has no navigation blocker, so the click is caught before React Router sees it.
  //The browser's Back button is not covered.
  useEffect(() => {
    if (!dirty) return undefined;
    const handleClick = (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      setDialog({
        kind: "leave",
        //React Router keeps a link's state outside the DOM: the "Log in" links repeat it in data-from
        next: () =>
          navigate(`${url.pathname}${url.search}${url.hash}`, {
            state: link.dataset.from ? { from: link.dataset.from } : undefined,
          }),
      });
    };
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [dirty, navigate]);

  //When the selected slot starts while the page is open, the editor goes away: the focus moves to the
  //notice that explains why, instead of being lost
  const lastStarted = useRef({ id: null, started: false });
  useEffect(() => {
    const before = lastStarted.current;
    lastStarted.current = { id: selectedId, started: selectedStarted };
    if (before.id !== selectedId || before.started || !selectedStarted) return;
    if (!document.activeElement || document.activeElement === document.body) {
      noticeRef.current?.focus();
    }
  }, [selectedId, selectedStarted]);

  const selectSlot = (slot) => {
    if (slot.id === selectedId) return;
    guard(() => {
      showSlot(slot);
      syncUrl(date, slot.id);
    });
  };

  const reloadDay = () => guard(() => loadDay(date, selectedId));
  const retryDay = () => loadDay(date, requestedSlot.current);

  const editDraft = (value) => {
    setDraft(value);
    //An old result no longer describes the text; "started" and "missing" still do
    setFeedback((current) =>
      current && (current.started || current.missing) ? current : null,
    );
  };

  const setSlotMenu = (slotId, menu) =>
    setDay((current) => ({
      ...current,
      slots: current.slots.map((slot) =>
        slot.id === slotId ? { ...slot, menu } : slot,
      ),
    }));

  const handleWriteError = (err, slot) => {
    const problem = describeMenuError(err, { saving: true });
    if (problem.started) {
      setStartedIds((current) => new Set(current).add(slot.id));
    }
    if (selectedSlotId.current !== slot.id) return;
    if (problem.started) {
      //The notice explains it (and keeps the text, if there are changes)
      setFeedback(null);
      setFocusTarget("notice");
      return;
    }
    setFeedback({ tone: "error", ...problem });
    //The Save button was disabled during the request: the focus moves to the message
    setFocusTarget("feedback");
  };

  const save = async () => {
    if (!canSave) return;
    const slot = selected;
    setBusy("save");
    setFeedback(null);
    try {
      const result = await saveSlotMenu(slot.id, draft);
      setSlotMenu(slot.id, result.menu);
      if (selectedSlotId.current !== slot.id) return;
      //The API saves the trimmed text: the editor shows exactly what was saved
      setDraft(result.menu ?? "");
      setCopiedFrom(null);
      setFeedback({
        tone: "success",
        message: `Menu saved for ${formatTimeRange(slot.startAt, slot.endAt)}. Other slots keep their own menu.`,
      });
      setFocusTarget("feedback");
    } catch (err) {
      handleWriteError(err, slot);
    } finally {
      setBusy(null);
    }
  };

  const removeMenu = async () => {
    const slot = selected;
    setBusy("remove");
    setFeedback(null);
    try {
      await saveSlotMenu(slot.id, null);
      setSlotMenu(slot.id, null);
      if (selectedSlotId.current !== slot.id) return;
      setDraft("");
      setCopiedFrom(null);
      setFeedback({
        tone: "success",
        message: `Menu removed from ${formatTimeRange(slot.startAt, slot.endAt)}.`,
      });
      setFocusTarget("feedback");
    } catch (err) {
      handleWriteError(err, slot);
    } finally {
      setBusy(null);
      setDialog(null);
    }
  };

  const discardChanges = () => {
    setDraft(savedMenu ?? "");
    setCopiedFrom(null);
    setFeedback(null);
    setDialog(null);
    setFocusTarget("editor");
  };

  const applyPreviousMenu = (entry) => {
    setDraft(entry.menu);
    //Choosing the menu this slot already has changes nothing, so there is nothing to save
    setCopiedFrom(normalizeMenu(entry.menu) === savedMenu ? null : entry.lastSlot);
    setFeedback(null);
    setDialog(null);
    setFocusTarget("editor");
  };

  const slotStatus = (slot) => {
    if (isStarted(slot)) {
      return {
        label: slot.menu ? "Started · menu fixed" : "Started · no menu",
        Icon: Lock,
        className: "bg-slate-100 text-slate-700",
      };
    }
    if (slot.menu) {
      return {
        label: "Menu set",
        Icon: CheckCircle2,
        className: "bg-emerald-50 text-emerald-800",
      };
    }
    return {
      label: "No menu yet",
      Icon: UtensilsCrossed,
      className: "bg-amber-50 text-amber-800",
    };
  };

  const range = selected ? formatTimeRange(selected.startAt, selected.endAt) : "";
  const slotLabel = selected
    ? `${formatLongDate(selected.startAt)} · ${range}`
    : "";
  const describedBy = [
    selectedStarted && dirty ? startedNoticeId : null,
    helpId,
    counterId,
    tooLong ? limitId : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-8">
        <BackToHomeLink className="mb-6" />
        <div className="mb-6">
          <h1 className="text-3xl font-extrabold tracking-tight">Menus</h1>
          <p className="text-sm text-slate-600 mt-1">
            Write the menu of each meal slot, so hikers know what the hut serves and when. You can
            start from a menu used before.
          </p>
        </div>

        {/* --- Day and its slots --- */}
        <section
          aria-labelledby="menus-day-heading"
          className="bg-white rounded-2xl border border-slate-100 shadow-xs p-4 sm:p-5 mb-6"
        >
          <h2 id="menus-day-heading" className="sr-only">
            Day and slots
          </h2>
          <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-4">
            <label className="block sm:w-56">
              <span className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Day
              </span>
              <input
                type="date"
                value={dateInput}
                min="1900-01-01"
                max="2199-12-31"
                onChange={(e) => setDateInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") changeDate(dateInput);
                }}
                //An incomplete date goes back to the day shown
                onBlur={() => !isValidDate(dateInput) && setDateInput(date)}
                disabled={busy !== null}
                className={inputClass}
              />
            </label>
            <p className="text-base font-semibold text-emerald-800 sm:pb-2">
              {formatDay(date)}
            </p>
          </div>

          <div className="mt-5">
            {day.status === "loading" && (
              <p
                role="status"
                className="flex items-center justify-center gap-2 py-8 text-slate-600"
              >
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Loading the slots…
              </p>
            )}

            {day.status === "error" && (
              <div
                role="alert"
                className="p-4 bg-red-50 border border-red-100 rounded-xl flex flex-wrap items-center gap-3 text-red-700 text-sm"
              >
                <AlertCircle className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
                <span className="flex-1">
                  {day.error.message}
                  {day.error.login && (
                    <>
                      {" "}
                      <Link
                        to="/login"
                        state={{ from: location.pathname + location.search }}
                        data-from={location.pathname + location.search}
                        className="font-semibold underline"
                      >
                        Log in
                      </Link>
                    </>
                  )}
                </span>
                {(day.error.retry || day.error.missing) && (
                  <button
                    type="button"
                    onClick={retryDay}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 font-medium hover:bg-red-50"
                  >
                    <RefreshCcw className="w-4 h-4" aria-hidden="true" /> Retry
                  </button>
                )}
              </div>
            )}

            {day.status === "success" && day.slots.length === 0 && (
              <div className="flex flex-col items-center text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8">
                <CalendarSearch className="w-9 h-9 text-slate-500 mb-3" aria-hidden="true" />
                <p className="font-semibold">No meal slots on {formatDay(date)}</p>
                <p className="text-sm text-slate-600 mt-1">
                  Menus belong to slots: choose another day, or create the slots on the{" "}
                  <Link to="/staff/slots" className="font-semibold text-emerald-800 underline">
                    Time slots
                  </Link>{" "}
                  page first.
                </p>
              </div>
            )}

            {day.status === "success" && day.slots.length > 0 && (
              <>
                <p className="text-xs font-semibold text-slate-600 uppercase mb-2">
                  Slots of the day
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {day.slots.map((slot) => {
                    const status = slotStatus(slot);
                    const isSelected = slot.id === selectedId;
                    return (
                      <li key={slot.id}>
                        <button
                          type="button"
                          onClick={() => selectSlot(slot)}
                          disabled={busy !== null && !isSelected}
                          aria-current={isSelected ? "true" : undefined}
                          className={`cursor-pointer w-full h-full text-left rounded-xl border-2 p-3 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                            isSelected
                              ? "border-emerald-600 bg-emerald-50/60"
                              : "border-slate-200 bg-white hover:border-emerald-400"
                          }`}
                        >
                          <span className="flex items-center gap-2 font-bold text-slate-900">
                            <Clock className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                            {formatTimeRange(slot.startAt, slot.endAt)}
                          </span>
                          <span
                            className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${status.className}`}
                          >
                            <status.Icon className="w-3.5 h-3.5" aria-hidden="true" />
                            {status.label}
                          </span>
                          {isSelected && dirty && (
                            <span className="mt-1 block text-xs font-semibold text-orange-800">
                              Unsaved changes
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </section>

        {/* --- Menu of the selected slot --- */}
        {selected && (
          <section aria-labelledby="menus-slot-heading">
            <div className="mb-4">
              <h2 id="menus-slot-heading" className="text-xl font-bold text-slate-900">
                Menu of the {range} slot
              </h2>
              <p className="text-sm text-slate-600">{formatLongDate(selected.startAt)}</p>
            </div>

            {selectedStarted && !dirty ? (
              //Read-only: the menu of a slot that has started stays as hikers saw it
              <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-5 sm:p-6">
                <p
                  ref={noticeRef}
                  tabIndex={-1}
                  className="flex items-start gap-2 rounded-xl bg-slate-100 p-3 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <Lock className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                  This slot started at {formatTime(selected.startAt)}, so its menu can no longer be
                  changed.
                </p>
                <div className="mt-5">
                  {savedMenu ? (
                    <MenuMarkdown menu={savedMenu} />
                  ) : (
                    <p className="text-sm text-slate-600">No menu was set for this slot.</p>
                  )}
                </div>
                {feedback && (
                  <Feedback ref={feedbackRef} feedback={feedback} location={location} onReload={reloadDay} />
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Editor */}
                <div className="lg:col-span-7 min-w-0 bg-white rounded-2xl border border-slate-100 shadow-xs p-5 sm:p-6">
                  {selectedStarted && (
                    <div
                      ref={noticeRef}
                      tabIndex={-1}
                      id={startedNoticeId}
                      role="alert"
                      className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                    >
                      <Lock className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                      <p>
                        This slot started at {formatTime(selected.startAt)}, so its menu can no longer
                        be changed. Your changes were not saved: the text is still below, so you can
                        copy it.
                      </p>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
                    <label htmlFor={editorId} className="text-sm font-semibold text-slate-900">
                      Menu text
                    </label>
                    <button
                      type="button"
                      onClick={() => setDialog("previous")}
                      disabled={selectedStarted || busy !== null}
                      className="cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:border-emerald-600 hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
                    >
                      <History className="w-4 h-4" aria-hidden="true" /> Use a previous menu
                    </button>
                  </div>

                  {copiedFrom && (
                    <p className="mb-3 flex items-start gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-900">
                      <History className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                      <span>
                        Copied from the menu last used on {lastUsedLabel(copiedFrom.startAt)}. It is
                        not saved yet: change it if needed, then save. The original stays as it is.
                      </span>
                    </p>
                  )}

                  <MenuEditor
                    ref={editorRef}
                    id={editorId}
                    value={draft}
                    onChange={editDraft}
                    readOnly={selectedStarted || busy !== null}
                    invalid={tooLong}
                    describedBy={describedBy}
                  />

                  <div className="mt-2 flex flex-col sm:flex-row sm:justify-between gap-1 text-xs text-slate-600">
                    <p id={helpId}>
                      Bold <code className="font-mono">**text**</code>, italic{" "}
                      <code className="font-mono">*text*</code>. Start a line with{" "}
                      <code className="font-mono">-</code> and a space for an item, with two spaces
                      before the <code className="font-mono">-</code> for a sub-item.
                    </p>
                    <p
                      id={counterId}
                      className={`sm:text-right whitespace-nowrap ${tooLong ? "font-semibold text-red-700" : ""}`}
                    >
                      {formatCount(length)} / {formatCount(MAX_MENU_LENGTH)} characters
                    </p>
                  </div>
                  {tooLong && (
                    <p id={limitId} role="alert" className="mt-2 flex items-center gap-1.5 text-sm text-red-700">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                      The menu can have at most {formatCount(MAX_MENU_LENGTH)} characters. Shorten it to
                      save it.
                    </p>
                  )}
                  {!selectedStarted && savedMenu && normalizedDraft === null && (
                    <p className="mt-2 text-sm text-slate-700">
                      The text is empty. To delete the menu of this slot, use “Remove menu”.
                    </p>
                  )}

                  {feedback && (
                    <Feedback ref={feedbackRef} feedback={feedback} location={location} onReload={reloadDay} />
                  )}

                  <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    {dirty && (
                      <button
                        type="button"
                        onClick={() => setDialog("discard")}
                        disabled={busy !== null}
                        className="cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
                      >
                        <Undo2 className="w-4 h-4" aria-hidden="true" /> Discard changes
                      </button>
                    )}
                    {savedMenu && !selectedStarted && (
                      <button
                        type="button"
                        onClick={() => setDialog("remove")}
                        disabled={busy !== null}
                        className="cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-700 hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" /> Remove menu
                      </button>
                    )}
                    {!selectedStarted && (
                      <button
                        type="button"
                        onClick={save}
                        disabled={!canSave}
                        className="cursor-pointer sm:ml-auto inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-700 disabled:shadow-none transition-colors"
                      >
                        {busy === "save" ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Save className="w-4 h-4" aria-hidden="true" />
                        )}
                        {busy === "save" ? "Saving…" : "Save menu"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Preview and rules: on small screens they come after the editor */}
                <div className="lg:col-span-5 min-w-0 space-y-4">
                  <section
                    aria-labelledby="menus-preview-heading"
                    className="bg-white rounded-2xl border border-slate-100 shadow-xs p-5 sm:p-6"
                  >
                    <h3 id="menus-preview-heading" className="text-lg font-bold text-slate-900">
                      Preview
                    </h3>
                    <p className="text-xs text-slate-600">How hikers will see the menu</p>
                    <div className="mt-4 border-t border-slate-100 pt-4">
                      {normalizedDraft ? (
                        //The trimmed text, exactly what Save sends and hikers will see
                        <MenuMarkdown menu={normalizedDraft} />
                      ) : (
                        <p className="text-sm italic text-slate-600">Menu not available yet</p>
                      )}
                    </div>
                  </section>

                  <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5 text-sm text-emerald-900">
                    <p className="flex items-center gap-2 font-semibold">
                      <Info className="w-4 h-4" aria-hidden="true" /> About this slot
                    </p>
                    <ul className="mt-2 list-disc pl-5 space-y-1">
                      <li>
                        You can write, change or remove this menu until the slot starts, at{" "}
                        {formatTime(selected.startAt)} on {formatLongDate(selected.startAt)}. After
                        that it stays as hikers saw it.
                      </li>
                      <li>Changes apply only to this slot, even if other slots have the same menu.</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {dialog === "previous" && selected && (
        <PreviousMenusDialog
          slotLabel={slotLabel}
          currentMenu={savedMenu}
          hasUnsavedChanges={dirty}
          onUse={applyPreviousMenu}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog === "remove" && selected && (
        <ConfirmDialog
          title="Remove this menu?"
          confirmLabel="Remove menu"
          busyLabel="Removing…"
          cancelLabel="Keep menu"
          danger
          busy={busy === "remove"}
          onConfirm={removeMenu}
          onClose={() => setDialog(null)}
          returnFocusRef={editorRef}
        >
          <p>
            The {slotLabel} slot will have no menu. Other slots with the same menu keep it.
          </p>
          {dirty && <p>Your unsaved changes will be lost too.</p>}
        </ConfirmDialog>
      )}

      {dialog === "discard" && selected && (
        <ConfirmDialog
          title="Discard your changes?"
          confirmLabel="Discard changes"
          cancelLabel="Keep editing"
          danger
          onConfirm={discardChanges}
          onClose={() => setDialog(null)}
          returnFocusRef={editorRef}
        >
          <p>
            {savedMenu
              ? "The editor goes back to the saved menu of this slot."
              : "The editor is emptied: this slot has no saved menu."}
          </p>
        </ConfirmDialog>
      )}

      {dialog?.kind === "leave" && (
        <ConfirmDialog
          title="Leave without saving?"
          confirmLabel="Discard changes"
          cancelLabel="Keep editing"
          danger
          onConfirm={() => {
            const { next } = dialog;
            setDialog(null);
            next();
          }}
          onClose={() => {
            dialog.cancel?.();
            setDialog(null);
          }}
          returnFocusRef={editorRef}
        >
          <p>The menu you are writing for {slotLabel} has not been saved.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

//The result of the last save or removal; it takes the focus after a success, because the button is gone
const Feedback = React.forwardRef(function Feedback({ feedback, location, onReload }, ref) {
  const success = feedback.tone === "success";
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={success ? "status" : "alert"}
      className={`mt-4 flex flex-wrap items-start gap-2 rounded-xl border p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
        success
          ? "border-emerald-200 bg-emerald-50 text-emerald-900"
          : "border-red-100 bg-red-50 text-red-700"
      }`}
    >
      {success ? (
        <CheckCircle2 className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
      ) : (
        <AlertCircle className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
      )}
      <p className="flex-1 min-w-0">
        {feedback.message}
        {feedback.login && (
          <>
            {" "}
            <Link
              to="/login"
              state={{ from: location.pathname + location.search }}
              data-from={location.pathname + location.search}
              className="font-semibold underline"
            >
              Log in
            </Link>
          </>
        )}
      </p>
      {feedback.missing && (
        <button
          type="button"
          onClick={onReload}
          className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 font-medium hover:bg-red-50"
        >
          <RefreshCcw className="w-4 h-4" aria-hidden="true" /> Reload day
        </button>
      )}
    </div>
  );
});
