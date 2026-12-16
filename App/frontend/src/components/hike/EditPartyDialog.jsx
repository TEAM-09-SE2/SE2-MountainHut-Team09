import React, { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import ModalDialog from "../common/ModalDialog";
import PartyEditor from "./PartyEditor";
import usePartyForm from "../../hooks/usePartyForm";
import { updateHikeParty } from "../../services/hikeApi";
import { formatHikeDateTime } from "../../utils/hikeFormat";
import { partyFromHike, samePartyPayload, toPartyPayload } from "../../utils/partyFormat";
import { describePartyUpdateError } from "../../utils/partyErrors";

/**
 * Changes the party of a registered hike until its departure (MH-23), from "My hikes".
 * Saving sends the whole party (PUT /api/v1/hikes/:id/party).
 * - `onSaved(hike)`: the hike as the API saved it;
 * - `onStale()`: the hike can no longer be changed (started, completed, not found): reload the list;
 * - `onAuthError("login" | "password")`: hand over to the login / password change pages.
 * Closing with unsaved changes asks first, so typed members are not lost by a stray Escape.
 */
export default function EditPartyDialog({ hike, onClose, onSaved, onStale, onAuthError, returnFocusRef }) {
  const titleId = useId();
  const descriptionId = useId();
  const [initialParty] = useState(() => partyFromHike(hike));
  const partyForm = usePartyForm(initialParty);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  //The party of this hike can no longer be changed: only "Close" is left
  const [final, setFinal] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const savingRef = useRef(false);
  const keepEditingRef = useRef(null);
  const errorRef = useRef(null);

  const dirty = !samePartyPayload(partyForm.party, initialParty);

  useEffect(() => {
    if (confirmDiscard) keepEditingRef.current?.focus();
  }, [confirmDiscard]);

  useEffect(() => {
    if (final) errorRef.current?.focus();
  }, [final]);

  //Escape while "Discard your changes?" is shown means "keep editing"
  const requestClose = () => {
    if (savingRef.current) return;
    if (confirmDiscard) setConfirmDiscard(false);
    else if (dirty && !final) setConfirmDiscard(true);
    else onClose();
  };

  const change = (party) => {
    partyForm.setParty(party);
    setError("");
  };

  const save = async (event) => {
    event.preventDefault();
    if (savingRef.current || final) return;

    setError("");
    const firstWrong = partyForm.revealAll();
    if (firstWrong) {
      document.getElementById(firstWrong)?.focus();
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const saved = await updateHikeParty(hike.id, toPartyPayload(partyForm.party));
      onSaved(saved);
    } catch (err) {
      const outcome = describePartyUpdateError(err);
      if (outcome.auth) {
        onAuthError(outcome.auth);
        return;
      }
      setError(outcome.message);
      if (outcome.final) {
        setFinal(true);
        onStale();
      } else {
        errorRef.current?.focus();
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      labelledBy={titleId}
      describedBy={descriptionId}
      returnFocusRef={returnFocusRef}
      busy={saving}
      onClose={requestClose}
      className="max-w-2xl"
    >
      <form noValidate onSubmit={save} aria-busy={saving}>
        <div className="p-5 sm:p-6 border-b border-slate-100">
          <h2 id={titleId} className="text-lg font-bold text-slate-900">
            Edit the party
          </h2>
          <p id={descriptionId} className="mt-1 text-sm text-slate-600 break-words">
            Hike to <strong>{hike.destination}</strong>, departure {formatHikeDateTime(hike.departureAt)}. You
            can change the party until the departure.
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <PartyEditor
            party={partyForm.party}
            onChange={change}
            errors={partyForm.visibleErrors}
            onBlur={partyForm.touch}
            disabled={saving || final}
          />

          {error && (
            <div
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className="mt-5 p-3 bg-red-50 border border-red-100 rounded-xl flex items-start gap-2 text-sm text-red-700 outline-none"
            >
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" /> {error}
            </div>
          )}
        </div>

        <div className="px-5 pb-5 sm:px-6 sm:pb-6">
          {confirmDiscard ? (
            <div
              role="group"
              aria-label="Discard your changes?"
              className="flex flex-wrap items-center justify-end gap-3 rounded-xl bg-amber-50 p-3"
            >
              <p className="mr-auto text-sm font-medium text-amber-900">Discard your changes to the party?</p>
              <button
                ref={keepEditingRef}
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 transition-colors"
              >
                Discard
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={requestClose}
                disabled={saving}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors disabled:cursor-not-allowed disabled:opacity-60"
              >
                {final ? "Close" : "Cancel"}
              </button>
              {!final && (
                <button
                  type="submit"
                  disabled={saving}
                  className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 transition-colors disabled:cursor-wait disabled:opacity-70"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  {saving ? "Saving…" : "Save party"}
                </button>
              )}
            </div>
          )}
        </div>
      </form>
    </ModalDialog>
  );
}
