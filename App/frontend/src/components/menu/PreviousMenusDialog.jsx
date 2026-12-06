import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AlertCircle, History, Loader2, RefreshCcw, X } from "lucide-react";
import ModalDialog from "../common/ModalDialog";
import MenuMarkdown from "./MenuMarkdown";
import { describeMenuError } from "./menuErrors";
import { fetchPreviousMenus } from "../../services/menuApi";
import { formatLongDate, formatTime } from "../../utils/bookingFormat";

export const lastUsedLabel = (startAt) =>
  `${formatLongDate(startAt)} · ${formatTime(startAt)}`;

//MH-10: the menus written so far, newest first. Choosing one only copies its text into the editor:
//nothing is saved, and the slot that used it keeps its own menu.
export default function PreviousMenusDialog({
  slotLabel,
  currentMenu,
  hasUnsavedChanges,
  onUse,
  onClose,
}) {
  const titleId = useId();
  const descriptionId = useId();
  const location = useLocation();
  const closeRef = useRef(null);
  const keepRef = useRef(null);
  const [state, setState] = useState({ status: "loading", menus: [] });
  //The menu waiting for "Replace" while the editor has unsaved changes
  const [toConfirm, setToConfirm] = useState(null);

  const load = useCallback(async () => {
    setState({ status: "loading", menus: [] });
    try {
      const menus = await fetchPreviousMenus();
      setState({ status: "success", menus: menus ?? [] });
    } catch (err) {
      setState({ status: "error", menus: [], error: describeMenuError(err) });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (toConfirm) keepRef.current?.focus();
  }, [toConfirm]);

  const choose = (entry) => {
    if (hasUnsavedChanges) setToConfirm(entry);
    else onUse(entry);
  };

  return (
    <ModalDialog
      labelledBy={titleId}
      describedBy={descriptionId}
      initialFocusRef={closeRef}
      onClose={onClose}
      className="max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden"
    >
      <div className="flex items-start gap-3 border-b border-slate-100 p-5 sm:p-6">
        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <History className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-lg font-bold text-slate-900">
            Use a previous menu
          </h2>
          <p id={descriptionId} className="mt-1 text-sm text-slate-600">
            Choose a menu to copy into the editor of {slotLabel}. You can change the copy before saving
            it; the original menu and the other slots stay as they are.
          </p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="cursor-pointer -m-1 rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {toConfirm && (
        <div
          role="alert"
          className="border-b border-amber-200 bg-amber-50 px-5 py-4 sm:px-6 text-sm text-amber-900"
        >
          <p className="font-semibold">Replace the text you have not saved?</p>
          <p className="mt-1">
            The editor has changes that are not saved. They will be replaced by the menu last used on{" "}
            {lastUsedLabel(toConfirm.lastSlot.startAt)}.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              ref={keepRef}
              type="button"
              onClick={() => setToConfirm(null)}
              className="cursor-pointer rounded-lg border border-amber-300 bg-white px-3 py-2 font-medium text-amber-900 hover:bg-amber-100 transition-colors"
            >
              Keep my text
            </button>
            <button
              type="button"
              onClick={() => onUse(toConfirm)}
              className="cursor-pointer rounded-lg bg-emerald-700 px-3 py-2 font-medium text-white hover:bg-emerald-800 transition-colors"
            >
              Replace text
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-5 sm:p-6">
        {state.status === "loading" && (
          <output className="flex items-center justify-center gap-2 py-12 text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Loading previous menus…
          </output>
        )}

        {state.status === "error" && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
            <span className="flex-1">
              {state.error.message}
              {state.error.login && (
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
            {state.error.retry && (
              <button
                type="button"
                onClick={load}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 font-medium hover:bg-red-50"
              >
                <RefreshCcw className="h-4 w-4" aria-hidden="true" /> Retry
              </button>
            )}
          </div>
        )}

        {state.status === "success" && state.menus.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
            <p className="font-semibold text-slate-900">No menus written yet</p>
            <p className="mt-1 text-sm text-slate-600">
              Write the first one in the editor: once saved, it can be reused for other slots.
            </p>
          </div>
        )}

        {state.status === "success" && state.menus.length > 0 && (
          <ul className="space-y-4">
            {state.menus.map((entry) => {
              const label = lastUsedLabel(entry.lastSlot.startAt);
              return (
                <li
                  key={entry.lastSlot.id}
                  className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-5"
                >
                  <p className="text-xs font-semibold text-slate-600">
                    Last used: {label}
                    {currentMenu === entry.menu && (
                      <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800">
                        Saved for this slot
                      </span>
                    )}
                  </p>
                  {/* On phones the button comes after the menu it copies, on wider screens beside it */}
                  <MenuMarkdown menu={entry.menu} className="min-w-0 sm:col-start-1" />
                  <button
                    type="button"
                    onClick={() => choose(entry)}
                    aria-label={`Use this menu, last used on ${label}`}
                    className="cursor-pointer inline-flex items-center justify-center rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 transition-colors sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:self-start"
                  >
                    Use this menu
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex justify-end border-t border-slate-100 p-4 sm:px-6">
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
        >
          Back to the editor
        </button>
      </div>
    </ModalDialog>
  );
}
