import React, { useId, useRef } from "react";
import { Loader2 } from "lucide-react";
import ModalDialog from "./ModalDialog";

//Asks before an action that loses something (removing a menu, discarding changes).
//The focus starts on the safe button, so Enter or Escape never confirms by mistake.
export default function ConfirmDialog({
  title,
  children,
  confirmLabel,
  busyLabel,
  cancelLabel = "Cancel",
  danger = false,
  busy = false,
  onConfirm,
  onClose,
  returnFocusRef,
}) {
  const titleId = useId();
  const bodyId = useId();
  const cancelRef = useRef(null);

  return (
    <ModalDialog
      role="alertdialog"
      labelledBy={titleId}
      describedBy={bodyId}
      initialFocusRef={cancelRef}
      returnFocusRef={returnFocusRef}
      busy={busy}
      onClose={onClose}
      className="max-w-md p-6"
    >
      <h2 id={titleId} className="text-lg font-bold text-slate-900">
        {title}
      </h2>
      <div id={bodyId} className="mt-2 text-sm text-slate-600 space-y-2">
        {children}
      </div>

      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          ref={cancelRef}
          type="button"
          onClick={onClose}
          disabled={busy}
          className="cursor-pointer inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-80 transition-colors ${
            danger ? "bg-red-700 hover:bg-red-800" : "bg-emerald-700 hover:bg-emerald-800"
          }`}
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {busy && busyLabel ? busyLabel : confirmLabel}
        </button>
      </div>
    </ModalDialog>
  );
}
