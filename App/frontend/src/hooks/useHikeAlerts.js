import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { fetchCurrentUser } from "../services/authApi";
import { fetchHikeAlerts } from "../services/hikeAlertApi";
import { byUrgency } from "../utils/hikeAlertFormat";
import {
  forgetOldAlerts,
  markAlertSeen,
  readSeenAlertIds,
  seenAlertsKey,
} from "../utils/seenHikeAlerts";

//MH-24: the API is checked every minute, like the alert job that creates the alerts
export const ALERT_CHECK_INTERVAL = 60 * 1000;

const STAFF_ROLES = new Set(["employee", "warden"]);

//`current` is the alert on screen, `queue` the new ones waiting for it to be acknowledged, and
//`position` the number of pop-ups shown one after the other ("2 of 3")
const NO_ALERTS = { current: null, queue: [], position: 0 };

//The count starts again once every alert has been acknowledged
const settle = (state) =>
  state.current || state.queue.length > 0 ? state : { ...state, position: 0 };

function alertsReducer(state, action) {
  switch (action.type) {
    case "received": {
      const answerIds = new Set(action.alerts.map((alert) => alert.id));
      const queuedIds = new Set(state.queue.map((alert) => alert.id));
      //A waiting alert that is no longer in the answer is not shown: a newer alert of the same
      //hike replaces it, or the hiker came back in the meantime (the return alert follows)
      const kept = state.queue.filter((alert) => answerIds.has(alert.id));
      const added = action.alerts.filter(
        (alert) =>
          !action.seen.has(alert.id) && !queuedIds.has(alert.id) && alert.id !== state.current?.id,
      );
      return settle({ ...state, queue: [...kept, ...added].sort(byUrgency) });
    }
    //`seen` also holds the alerts shown in another tab of the same browser
    case "seen":
      return settle({ ...state, queue: state.queue.filter((alert) => !action.seen.has(alert.id)) });
    case "show":
      return {
        current: action.alert,
        queue: state.queue.filter(
          (alert) => alert.id !== action.alert.id && !action.seen.has(alert.id),
        ),
        position: state.position + 1,
      };
    case "acknowledge":
      return settle({ ...state, current: null });
    case "reset":
      return NO_ALERTS;
    default:
      return state;
  }
}

//A hidden tab keeps its alerts for later, so they pop up in the tab the staff member is looking at
function usePageVisible() {
  const [visible, setVisible] = useState(() => document.visibilityState !== "hidden");
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

/**
 * MH-24: while a staff member is logged in, checks GET /staff/hike-alerts every minute, on every
 * page, and gives the alerts not shown yet in this browser one at a time, the missing ones first.
 * An alert counts as shown when it appears on screen; `acknowledge` closes it.
 */
export default function useHikeAlerts() {
  const { user, setUser } = useAuth();
  const userId = user?.id;
  //A temporary password must be changed first: the API refuses everything else until then
  const enabled = Boolean(user) && STAFF_ROLES.has(user.role) && !user.mustChangePassword;

  const [state, dispatch] = useReducer(alertsReducer, NO_ALERTS);
  const pageVisible = usePageVisible();
  //Only the answer to the latest request is used, so a slow one cannot bring back old alerts
  const latestRequest = useRef(0);

  useEffect(() => {
    if (!enabled) return undefined;

    const check = async () => {
      latestRequest.current += 1;
      const request = latestRequest.current;
      try {
        const alerts = await fetchHikeAlerts();
        if (request !== latestRequest.current) return;
        forgetOldAlerts(userId, alerts.map((alert) => alert.id));
        dispatch({ type: "received", alerts, seen: readSeenAlertIds(userId) });
      } catch (err) {
        if (request !== latestRequest.current) return;
        if (err.status === 401) {
          //The session is over: the protected pages send the user to the login page
          setUser(null);
        } else if (err.code === "PASSWORD_CHANGE_REQUIRED") {
          setUser((current) => (current ? { ...current, mustChangePassword: true } : current));
        } else if (err.status === 403) {
          //No longer staff: reload the user, so the checks stop and staff pages are left
          fetchCurrentUser()
            .then((currentUser) => setUser(currentUser))
            .catch((userError) => {
              if (userError.status === 401) setUser(null);
            });
        }
        //Network or server error: nothing to show, the next check is in a minute
      }
    };

    void check();
    const timer = setInterval(() => {
      void check();
    }, ALERT_CHECK_INTERVAL);
    return () => {
      clearInterval(timer);
      //Signed out or another user: the answer to a pending request is ignored, the alerts dropped
      latestRequest.current += 1;
      dispatch({ type: "reset" });
    };
  }, [enabled, userId, setUser]);

  //Another tab of this browser has shown an alert: it is not shown here again
  useEffect(() => {
    if (!enabled) return undefined;
    const key = seenAlertsKey(userId);
    const handleStorage = (event) => {
      if (event.key === key) dispatch({ type: "seen", seen: readSeenAlertIds(userId) });
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [enabled, userId]);

  //Shows the next alert once the previous one is acknowledged, and only in a visible tab.
  //It is marked as shown when it appears, so it does not come back after a reload.
  useEffect(() => {
    if (!enabled || !pageVisible || state.current || state.queue.length === 0) return;
    const seen = readSeenAlertIds(userId);
    const next = state.queue.find((alert) => !seen.has(alert.id));
    if (!next) {
      dispatch({ type: "seen", seen });
      return;
    }
    markAlertSeen(userId, next.id);
    dispatch({ type: "show", alert: next, seen });
  }, [enabled, pageVisible, userId, state]);

  const acknowledge = useCallback(() => dispatch({ type: "acknowledge" }), []);

  return {
    alert: state.current,
    position: state.position,
    total: state.position + state.queue.length,
    acknowledge,
  };
}
