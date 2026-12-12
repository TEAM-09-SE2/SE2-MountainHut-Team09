import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Mountain, RefreshCcw } from "lucide-react";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import BackToHomeLink from "../components/common/BackToHomeLink";
import ActiveHikeCard from "../components/hike/ActiveHikeCard";
import ActiveHikesSummary from "../components/hike/ActiveHikesSummary";
import { useAuth } from "../context/AuthContext";
import { fetchActiveHikes } from "../services/hikeApi";
import { formatTime } from "../utils/bookingFormat";
import { describeActiveHikesError } from "../utils/hikeErrors";

const REFRESH_INTERVAL = 60 * 1000;

//MH-21: the hikers currently on a hike, in the order of the API (earliest expected return first)
export default function StaffActiveHikes() {
  const { setUser } = useAuth();
  const [hikes, setHikes] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  //Only the answer to the latest request is used, so a slow one cannot bring back an old list
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    latestRequest.current += 1;
    const request = latestRequest.current;
    setLoading(true);
    try {
      const list = await fetchActiveHikes();
      if (request !== latestRequest.current) return;
      setHikes(list);
      setUpdatedAt(new Date());
      setError("");
    } catch (err) {
      if (request !== latestRequest.current) return;
      if (err.status === 401) {
        //Session expired: the route guard sends the user to the login page
        setUser(null);
        return;
      }
      if (err.code === "PASSWORD_CHANGE_REQUIRED") {
        setUser((current) => (current ? { ...current, mustChangePassword: true } : current));
        return;
      }
      //No longer staff: the hikers' data must not stay on the page.
      //With any other error the last list stays, with the time it was read.
      if (err.status === 403) setHikes(null);
      setError(describeActiveHikesError(err));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [setUser]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      void load();
    }, REFRESH_INTERVAL);
    return () => {
      clearInterval(timer);
      //The answer to a pending request is ignored
      latestRequest.current += 1;
    };
  }, [load]);

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-5xl mx-auto p-4 sm:p-6 lg:p-8">
        <BackToHomeLink className="mb-6" />
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">Active hikes</h1>
            <p className="text-sm text-slate-600 mt-1">
              The hikers currently on a hike, earliest expected return first. The list refreshes
              every minute.
            </p>
          </div>
          {hikes && (
            <p className="text-sm text-slate-600">
              Last updated at <span className="font-semibold">{formatTime(updatedAt)}</span>
            </p>
          )}
        </div>

        {/* Only the first load: the automatic refreshes do not hide the list */}
        {loading && !hikes && !error && (
          <div role="status" className="flex items-center justify-center gap-2 py-16 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Loading the active hikes…
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 p-4 bg-red-50 border border-red-100 rounded-xl flex flex-wrap items-center justify-between gap-3 text-red-700 text-sm"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                {error}
                {hikes && " The list below may be out of date."}
              </span>
            </span>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="cursor-pointer disabled:cursor-default disabled:opacity-60 inline-flex items-center gap-1.5 font-medium hover:underline"
            >
              <RefreshCcw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />{" "}
              Retry
            </button>
          </div>
        )}

        {hikes?.length === 0 && (
          <div className="text-center bg-white border border-slate-200 rounded-2xl p-10">
            <Mountain className="w-10 h-10 text-emerald-700 mx-auto mb-3" aria-hidden="true" />
            <h2 className="text-lg font-bold">No active hikes</h2>
            <p className="text-sm text-slate-600 mt-1">
              No hiker is on a hike right now. A hike appears here at its departure time.
            </p>
          </div>
        )}

        {hikes?.length > 0 && (
          <>
            <ActiveHikesSummary hikes={hikes} />
            <ul className="space-y-3">
              {hikes.map((hike) => (
                <ActiveHikeCard key={hike.id} hike={hike} updatedAt={updatedAt} />
              ))}
            </ul>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
