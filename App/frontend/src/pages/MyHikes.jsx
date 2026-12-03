import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Loader2, Mountain, Plus, RefreshCcw } from "lucide-react";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import HikeDetails from "../components/hike/HikeDetails";
import { useAuth } from "../context/AuthContext";
import { fetchMyHikes } from "../services/hikeApi";
import { hikeStatus } from "../utils/hikeFormat";
import { describeMyHikesError } from "../utils/hikeErrors";

const STATUS_BADGES = {
  upcoming: { label: "Upcoming", className: "bg-emerald-100 text-emerald-800" },
  "in-progress": { label: "In progress", className: "bg-amber-100 text-amber-800" },
  past: { label: "Past", className: "bg-slate-200 text-slate-700" },
};

function HikeCard({ hike }) {
  const status = hikeStatus(hike);
  const badge = STATUS_BADGES[status];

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
      <HikeDetails hike={hike} />
    </li>
  );
}

//The hikes the logged-in hiker has registered, latest departure first
export default function MyHikes() {
  const { setUser } = useAuth();
  const [hikes, setHikes] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-5xl mx-auto p-4 sm:p-6 lg:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">My hikes</h1>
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
              <HikeCard key={hike.id} hike={hike} />
            ))}
          </ul>
        )}
      </main>

      <Footer />
    </div>
  );
}
