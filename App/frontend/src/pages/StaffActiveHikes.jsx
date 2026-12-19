import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Loader2, Mountain, RefreshCcw } from "lucide-react";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import BackToHomeLink from "../components/common/BackToHomeLink";
import ActiveHikeCard from "../components/hike/ActiveHikeCard";
import ActiveHikesSummary from "../components/hike/ActiveHikesSummary";
import { useAuth } from "../context/AuthContext";
import { fetchCurrentUser } from "../services/authApi";
import { fetchActiveHikes } from "../services/hikeApi";
import { formatTime } from "../utils/bookingFormat";
import { describeActiveHikesError } from "../utils/hikeErrors";

const REFRESH_INTERVAL = 60 * 1000;
//How long "Updated" stays after the user refreshes the list
const UPDATED_NOTICE_TIME = 2000;

//MH-21: the hikers currently on a hike, in the order of the API (earliest expected return first)
export default function StaffActiveHikes() {
  const { setUser } = useAuth();
  const [hikes, setHikes] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  //Only for a refresh asked by the user: the automatic ones are silent
  const [refreshing, setRefreshing] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);
  const [error, setError] = useState("");
  //Only the answer to the latest request is used, so a slow one cannot bring back an old list
  const latestRequest = useRef(0);
  //The request in flight. A newer one cancels it, so a manual refresh overtaken by an
  //automatic one ends at once and Refresh can be used again
  const pendingRequest = useRef(null);
  //Refresh or Retry: only one of them is on the page
  const refreshButton = useRef(null);

  //True when the list has been updated
  const load = useCallback(async () => {
    latestRequest.current += 1;
    const request = latestRequest.current;
    pendingRequest.current?.abort();
    const controller = new AbortController();
    pendingRequest.current = controller;
    try {
      const list = await fetchActiveHikes({ signal: controller.signal });
      if (request !== latestRequest.current) return false;
      setHikes(list);
      setUpdatedAt(new Date());
      setError("");
      return true;
    } catch (err) {
      if (request !== latestRequest.current) return false;
      if (err.status === 401) {
        //Session expired: the route guard sends the user to the login page
        setUser(null);
        return false;
      }
      if (err.code === "PASSWORD_CHANGE_REQUIRED") {
        setUser((current) => (current ? { ...current, mustChangePassword: true } : current));
        return false;
      }
      //With any other error the last list stays, with the time it was read
      if (err.status === 403) {
        //No longer staff: the hikers' data must not stay on the page. The route guard
        //leaves the page when it gets the new role.
        setHikes(null);
        try {
          const currentUser = await fetchCurrentUser();
          if (request !== latestRequest.current) return false;
          setUser(currentUser);
        } catch (userError) {
          if (request !== latestRequest.current) return false;
          if (userError.status === 401) {
            setUser(null);
            return false;
          }
        }
      }
      setError(describeActiveHikesError(err));
      return false;
    } finally {
      if (pendingRequest.current === controller) pendingRequest.current = null;
    }
  }, [setUser]);

  const refresh = async () => {
    //The button is aria-disabled, so it keeps the keyboard focus but can still be clicked
    if (refreshing) return;
    setRefreshing(true);
    setJustUpdated(false);
    const updated = await load();
    setRefreshing(false);
    setJustUpdated(updated);
  };

  //Refresh and Retry take each other's place: the keyboard focus moves to the new button
  useEffect(() => {
    if (!refreshing) return undefined;
    return () => {
      if (document.activeElement === document.body) refreshButton.current?.focus();
    };
  }, [refreshing]);

  useEffect(() => {
    if (!justUpdated) return undefined;
    const timer = setTimeout(() => setJustUpdated(false), UPDATED_NOTICE_TIME);
    return () => clearTimeout(timer);
  }, [justUpdated]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      void load();
    }, REFRESH_INTERVAL);
    return () => {
      clearInterval(timer);
      //A pending request is cancelled, and its answer ignored
      latestRequest.current += 1;
      pendingRequest.current?.abort();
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
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              {/* Always on the page, so screen readers announce the text when it appears */}
              <div role="status">
                {justUpdated && (
                  <p className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-800">
                    <Check className="w-4 h-4" aria-hidden="true" /> Updated
                  </p>
                )}
              </div>
              {!justUpdated && (
                <p className="text-sm text-slate-600">
                  Last updated at <span className="font-semibold">{formatTime(updatedAt)}</span>
                </p>
              )}
              {/* After an error there is Retry, which does the same */}
              {!error && (
                <button
                  ref={refreshButton}
                  type="button"
                  onClick={refresh}
                  aria-disabled={refreshing}
                  className="cursor-pointer aria-disabled:cursor-default aria-disabled:opacity-60 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:border-emerald-600 transition-colors"
                >
                  <RefreshCcw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />{" "}
                  Refresh
                </button>
              )}
            </div>
          )}
        </div>

        {/* Only the first load: the automatic refreshes do not hide the list */}
        {!hikes && !error && (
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
              ref={refreshButton}
              type="button"
              onClick={refresh}
              aria-disabled={refreshing}
              className="cursor-pointer aria-disabled:cursor-default aria-disabled:opacity-60 inline-flex items-center gap-1.5 font-medium hover:underline"
            >
              <RefreshCcw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />{" "}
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
