import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2, Mountain, Plus, RefreshCcw, Users } from "lucide-react";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import HikeDetails from "../components/hike/HikeDetails";
import HikeParty from "../components/hike/HikeParty";
import EditPartyDialog from "../components/hike/EditPartyDialog";
import { useAuth } from "../context/AuthContext";
import { fetchMyHikes } from "../services/hikeApi";
import { hikeStatus } from "../utils/hikeFormat";
import { describeMyHikesError } from "../utils/hikeErrors";
import { canEditParty } from "../utils/partyFormat";

//The longest wait before checking again which parties can still be changed
const MAX_TIMER_MS = 60 * 60 * 1000;

const STATUS_BADGES = {
  upcoming: { label: "Upcoming", className: "bg-emerald-100 text-emerald-800" },
  "in-progress": { label: "In progress", className: "bg-amber-100 text-amber-800" },
  past: { label: "Past", className: "bg-slate-200 text-slate-700" },
};

function HikeCard({ hike, hikerName, notice, onEditParty }) {
  const status = hikeStatus(hike);
  const badge = STATUS_BADGES[status];
  //MH-23: the party can be changed until the departure
  const editable = canEditParty(hike);

  return (
    <li
      data-testid={`hike-${hike.id}`}
      className={`rounded-2xl border border-slate-200 p-5 sm:p-6 ${
        status === "past" ? "bg-slate-100" : "bg-white shadow-xs"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <h2 className="text-lg font-bold text-slate-900 break-words">{hike.destination}</h2>
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${badge.className}`}>
          {badge.label}
        </span>
      </div>
      {notice && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" /> {notice}
        </div>
      )}
      <HikeDetails hike={hike} />
      <div className="mt-4 pt-4 border-t border-slate-100">
        <HikeParty hike={hike} hikerName={hikerName} />
      </div>
      {editable && (
        <div className="mt-4 flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <p className="text-xs text-slate-500">You can change the party until the departure.</p>
          <button
            type="button"
            onClick={() => onEditParty(hike)}
            aria-label={`Edit the party of the hike to ${hike.destination}`}
            className="cursor-pointer inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:border-emerald-600 hover:text-emerald-800 transition-colors"
          >
            <Users className="w-4 h-4" aria-hidden="true" /> Edit party
          </button>
        </div>
      )}
    </li>
  );
}

//The hikes the logged-in hiker has registered, latest departure first
export default function MyHikes() {
  const { user, setUser } = useAuth();
  const [hikes, setHikes] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  //MH-23: the hike whose party is being changed, and a "Party updated" note per hike
  const [editing, setEditing] = useState(null);
  const [notices, setNotices] = useState({});
  //Bumped at the next departure, so the page re-renders and "Edit party" goes away when the hike starts
  const [departureTick, setDepartureTick] = useState(0);
  const headingRef = useRef(null);
  const hikerName = `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const list = await fetchMyHikes();
      setHikes(Array.isArray(list) ? list : []);
    } catch (err) {
      if (err.status === 401) {
        //Session expired: the route guard sends the hiker to the login page
        setUser(null);
        return;
      }
      if (err.code === "PASSWORD_CHANGE_REQUIRED") {
        setUser((current) => (current ? { ...current, mustChangePassword: true } : current));
        return;
      }
      setError(describeMyHikesError(err));
    } finally {
      setLoading(false);
    }
  }, [setUser]);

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

  //After a refused change the list on screen is out of date; a failure here keeps the old one
  const reloadQuietly = useCallback(async () => {
    try {
      const list = await fetchMyHikes();
      setHikes(Array.isArray(list) ? list : []);
    } catch {
      //The hiker still sees the reason in the dialog, and can reload the page
    }
  }, []);

  const openPartyEditor = (hike) => {
    setNotices((current) => ({ ...current, [hike.id]: "" }));
    setEditing(hike);
  };

  const partySaved = (saved) => {
    //The response has the hike's own fields: keep any other field the list had
    setHikes((current) =>
      (current ?? []).map((hike) => (hike.id === saved.id ? { ...hike, ...saved } : hike)),
    );
    setNotices((current) => ({ ...current, [saved.id]: "Party updated." }));
    setEditing(null);
  };

  const partyAuthError = (kind) => {
    setEditing(null);
    if (kind === "login") setUser(null);
    else setUser((current) => (current ? { ...current, mustChangePassword: true } : current));
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-5xl mx-auto p-4 sm:p-6 lg:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-extrabold tracking-tight outline-none">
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
              onClick={load}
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
                notice={notices[hike.id]}
                onEditParty={openPartyEditor}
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

      <Footer />
    </div>
  );
}
