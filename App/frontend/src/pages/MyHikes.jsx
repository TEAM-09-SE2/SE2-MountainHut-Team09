import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mountain,
  Plus,
  RefreshCcw,
  Users,
  XCircle,
} from "lucide-react";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import ConfirmDialog from "../components/common/ConfirmDialog";
import HikeDetails from "../components/hike/HikeDetails";
import HikeParty from "../components/hike/HikeParty";
import EditPartyDialog from "../components/hike/EditPartyDialog";
import { useAuth } from "../context/AuthContext";
import { completeHike, fetchMyHikes } from "../services/hikeApi";
import { hikeStatus, isHikeOverdue } from "../utils/hikeFormat";
import { describeCompleteHikeError, describeMyHikesError } from "../utils/hikeErrors";
import { canEditParty } from "../utils/partyFormat";

// The longest wait before checking again which parties can still be changed
const MAX_TIMER_MS = 60 * 60 * 1000;

const STATUS_BADGES = {
  planned: { label: "Planned", className: "bg-sky-100 text-sky-800" },
  in_progress: { label: "In progress", className: "bg-amber-100 text-amber-800" },
  completed: { label: "Completed", className: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "Cancelled", className: "bg-slate-200 text-slate-700" },
};

const ALREADY_STARTED_CANCEL_MESSAGE =
  "This hike has already started and can no longer be cancelled. If you have safely returned, mark it as completed.";

const hasHikeStarted = (hike, nowMs = Date.now()) => {
  const departureMs = new Date(hike?.departureAt).getTime();
  return Number.isFinite(departureMs) && departureMs <= nowMs;
};

const cardSurfaceClass = (isFinal, overdue) => {
  if (isFinal) return "border-slate-200 bg-slate-100";
  if (overdue) return "border-amber-300 bg-white shadow-xs";
  return "border-slate-200 bg-white shadow-xs";
};

function HikeCard({
  hike,
  hikerName,
  partyNotice,
  onEditParty,
  onRequestComplete,
  actionError,
  actionNotice,
}) {
  const status = hikeStatus(hike);
  const badge = STATUS_BADGES[status] ?? STATUS_BADGES.planned;
  const overdue = isHikeOverdue(hike);
  const canComplete = status === "planned" || status === "in_progress";
  const isFinal = status === "completed" || status === "cancelled";
  // MH-23: the party can be changed until the departure (only while planned)
  const editableParty = status === "planned" && canEditParty(hike);

  return (
    <li
      data-testid={`hike-${hike.id}`}
      className={`rounded-2xl border p-5 sm:p-6 ${cardSurfaceClass(isFinal, overdue)}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <h2 className="text-lg font-bold text-slate-900 break-words">{hike.destination}</h2>
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${badge.className}`}>
          {badge.label}
        </span>
      </div>

      {overdue && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
          <p>
            This hike is past its expected return time. Please mark it as completed once you are
            safely back so the hut knows no follow-up action is required.
          </p>
        </div>
      )}

      {partyNotice && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />{" "}
          {partyNotice}
        </div>
      )}

      {actionNotice && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{actionNotice}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      <HikeDetails hike={hike} />

      <div className="mt-4 pt-4 border-t border-slate-100">
        <HikeParty hike={hike} hikerName={hikerName} />
      </div>

      {(editableParty || canComplete) && (
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
          {editableParty && (
            <>
              <p className="text-xs text-slate-500 mr-auto">
                You can change the party until the departure.
              </p>
              <button
                type="button"
                onClick={() => onEditParty(hike)}
                aria-label={`Edit the party of the hike to ${hike.destination}`}
                className="cursor-pointer inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:border-emerald-600 hover:text-emerald-800 transition-colors"
              >
                <Users className="w-4 h-4" aria-hidden="true" /> Edit party
              </button>
            </>
          )}

          {canComplete &&
            (status === "planned" ? (
              <button
                type="button"
                onClick={() => onRequestComplete(hike)}
                className="cursor-pointer inline-flex items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 transition-colors"
              >
                <XCircle className="w-4 h-4" aria-hidden="true" /> Cancel hike
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onRequestComplete(hike)}
                className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Mark as completed
              </button>
            ))}
        </div>
      )}
    </li>
  );
}

// The hikes the logged-in hiker has registered, latest departure first
export default function MyHikes() {
  const { user, setUser } = useAuth();
  const [hikes, setHikes] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // MH-23: the hike whose party is being changed, and a "Party updated." note per hike
  const [editing, setEditing] = useState(null);
  const [partyNotices, setPartyNotices] = useState({});
  // Bumped at the next departure, so the page re-renders and "Edit party" goes away when the hike starts
  const [departureTick, setDepartureTick] = useState(0);
  // MH-22: hike completion / cancellation confirmation and per-card feedback
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [cardFeedback, setCardFeedback] = useState({});
  const headingRef = useRef(null);
  const loadSeqRef = useRef(0);
  const confirmedUpdatesRef = useRef(new Map());
  const hikerName = `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim();

  const markHikeStarted = useCallback((hikeId) => {
    setHikes((prev) =>
      Array.isArray(prev)
        ? prev.map((item) =>
            item.id === hikeId && hikeStatus(item) === "planned"
              ? { ...item, status: "in_progress" }
              : item,
          )
        : prev,
    );
    setCardFeedback((prev) => ({
      ...prev,
      [hikeId]: { error: ALREADY_STARTED_CANCEL_MESSAGE },
    }));
  }, []);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      const requestId = ++loadSeqRef.current;
      if (!silent) {
        setLoading(true);
        setError("");
      }
      try {
        const list = await fetchMyHikes();
        if (requestId !== loadSeqRef.current) return;
        const normalized = Array.isArray(list)
          ? list.map((item) => {
              const localClosed = confirmedUpdatesRef.current.get(item.id);
              if (localClosed && !item.completedAt) {
                return localClosed;
              }
              if (item.completedAt && localClosed) {
                confirmedUpdatesRef.current.delete(item.id);
              }
              return item;
            })
          : [];
        setHikes(normalized);
      } catch (err) {
        if (requestId !== loadSeqRef.current) return;
        if (err.status === 401) {
          // Session expired: the route guard sends the hiker to the login page
          setUser(null);
          return;
        }
        if (err.code === "PASSWORD_CHANGE_REQUIRED") {
          setUser((current) => (current ? { ...current, mustChangePassword: true } : current));
          return;
        }
        if (!silent) {
          setError(describeMyHikesError(err));
        }
      } finally {
        if (!silent && requestId === loadSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [setUser],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!hikes) return undefined;
    const current = Date.now();
    const departures = hikes
      .filter((hike) => canEditParty(hike, new Date(current)))
      .map((hike) => new Date(hike.departureAt).getTime());
    if (departures.length === 0) return undefined;
    const wait = Math.min(Math.min(...departures) - current + 500, MAX_TIMER_MS);
    const timer = setTimeout(() => setDepartureTick((tick) => tick + 1), wait);
    return () => clearTimeout(timer);
  }, [hikes, departureTick]);

  // After a refused party change the list on screen is out of date; a failure here keeps the old one
  const reloadQuietly = useCallback(() => load({ silent: true }), [load]);

  const openPartyEditor = (hike) => {
    setPartyNotices((current) => ({ ...current, [hike.id]: "" }));
    setEditing(hike);
  };

  const partySaved = (saved) => {
    // The response has the hike's own fields: keep any other field the list had
    setHikes((current) =>
      (current ?? []).map((hike) => (hike.id === saved.id ? { ...hike, ...saved } : hike)),
    );
    setPartyNotices((current) => ({ ...current, [saved.id]: "Party updated." }));
    setEditing(null);
  };

  const partyAuthError = (kind) => {
    setEditing(null);
    if (kind === "login") setUser(null);
    else setUser((current) => (current ? { ...current, mustChangePassword: true } : current));
  };

  const handleRequestComplete = (hike) => {
    if (hikeStatus(hike) === "planned" && hasHikeStarted(hike)) {
      markHikeStarted(hike.id);
      return;
    }
    setCardFeedback((prev) => {
      const next = { ...prev };
      delete next[hike.id];
      return next;
    });
    setConfirmTarget(hike);
  };

  const handleConfirmComplete = async () => {
    if (!confirmTarget || submitting) return;
    const target = confirmTarget;
    if (hikeStatus(target) === "planned" && hasHikeStarted(target)) {
      setConfirmTarget(null);
      markHikeStarted(target.id);
      return;
    }
    setSubmitting(true);

    try {
      const updatedHike = await completeHike(target.id);
      const updatedStatus = hikeStatus(updatedHike);
      const notice =
        updatedStatus === "cancelled"
          ? "Planned hike cancelled."
          : "Hike marked as safely completed.";

      confirmedUpdatesRef.current.set(updatedHike.id, updatedHike);
      setHikes((prev) =>
        Array.isArray(prev)
          ? prev.map((item) => (item.id === updatedHike.id ? updatedHike : item))
          : prev,
      );
      setCardFeedback((prev) => ({
        ...prev,
        [updatedHike.id]: { notice },
      }));
      setPartyNotices((prev) => ({ ...prev, [updatedHike.id]: "" }));
      setConfirmTarget(null);
    } catch (err) {
      const mapped = describeCompleteHikeError(err);
      if (mapped.auth === "login") {
        setConfirmTarget(null);
        setUser(null);
        return;
      }
      if (mapped.auth === "password") {
        setConfirmTarget(null);
        setUser((current) => (current ? { ...current, mustChangePassword: true } : current));
        return;
      }
      setCardFeedback((prev) => ({
        ...prev,
        [target.id]: { error: mapped.message },
      }));
      setConfirmTarget(null);
      if (err.status === 409 || err.status === 404) {
        void load({ silent: true });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const confirmIsPlanned = confirmTarget ? hikeStatus(confirmTarget) === "planned" : false;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-5xl mx-auto p-4 sm:p-6 lg:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="text-3xl font-extrabold tracking-tight outline-none"
            >
              My hikes
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              The hikes you registered with the hut, latest departure first.
            </p>
          </div>
          <Link
            to="/my-hikes/new"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> Register a hike
          </Link>
        </div>

        {loading && (
          <div role="status" className="flex items-center justify-center gap-2 py-16 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Loading your hikes…
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="p-4 bg-red-50 border border-red-100 rounded-xl flex flex-wrap items-center justify-between gap-3 text-red-700 text-sm"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" /> {error}
            </span>
            <button
              type="button"
              onClick={() => load()}
              className="cursor-pointer inline-flex items-center gap-1.5 font-medium hover:underline"
            >
              <RefreshCcw className="w-4 h-4" aria-hidden="true" /> Retry
            </button>
          </div>
        )}

        {!loading && !error && hikes?.length === 0 && (
          <div className="text-center bg-white border border-slate-200 rounded-2xl p-10">
            <Mountain className="w-10 h-10 text-emerald-700 mx-auto mb-3" aria-hidden="true" />
            <h2 className="text-lg font-bold">No registered hikes</h2>
            <p className="text-sm text-slate-600 mt-1 mb-5">
              Register your planned hike before you leave: it appears here.
            </p>
            <Link
              to="/my-hikes/new"
              className="inline-flex rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 transition-colors"
            >
              Register a hike
            </Link>
          </div>
        )}

        {!loading && !error && hikes?.length > 0 && (
          <ul className="space-y-4">
            {hikes.map((hike) => (
              <HikeCard
                key={hike.id}
                hike={hike}
                hikerName={hikerName}
                partyNotice={partyNotices[hike.id]}
                onEditParty={openPartyEditor}
                onRequestComplete={handleRequestComplete}
                actionError={cardFeedback[hike.id]?.error}
                actionNotice={cardFeedback[hike.id]?.notice}
              />
            ))}
          </ul>
        )}
      </main>

      {editing && (
        <EditPartyDialog
          hike={editing}
          onClose={() => setEditing(null)}
          onSaved={partySaved}
          onStale={reloadQuietly}
          onAuthError={partyAuthError}
          returnFocusRef={headingRef}
        />
      )}

      {confirmTarget && (
        <ConfirmDialog
          title={confirmIsPlanned ? "Cancel planned hike?" : "Mark hike as completed?"}
          confirmLabel={confirmIsPlanned ? "Cancel hike" : "Mark as completed"}
          cancelLabel={confirmIsPlanned ? "Keep hike" : "Not yet"}
          busyLabel={confirmIsPlanned ? "Cancelling hike…" : "Marking as completed…"}
          danger={confirmIsPlanned}
          busy={submitting}
          onConfirm={handleConfirmComplete}
          onClose={() => {
            if (!submitting) setConfirmTarget(null);
          }}
        >
          {confirmIsPlanned ? (
            <>
              <p>
                Since your hike to <strong>{confirmTarget.destination}</strong> has not started yet,
                confirming this action will cancel it.
              </p>
              <p className="font-medium text-slate-700">This action cannot be undone.</p>
            </>
          ) : (
            <>
              <p>
                Confirm that you have safely completed your hike to{" "}
                <strong>{confirmTarget.destination}</strong> so the hut knows no follow-up action is
                required.
              </p>
              <p className="font-medium text-slate-700">This action cannot be undone.</p>
            </>
          )}
        </ConfirmDialog>
      )}

      <Footer />
    </div>
  );
}