//Hook that loads the occupancy of a period and keeps its state for the page: loading, success or
//error, the slots and the time of the last read. It cancels outdated requests and offers reload().
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchOccupancy } from "../services/occupancyApi";

const INITIAL = { period: null, status: "loading", slots: null, error: null, readAt: null };

//The occupancy of the slots between two days, read once per period and again on reload().
//- A newer request aborts the older one, so an old answer never replaces a newer period.
//- A reload of the same period keeps the previous numbers (the page dims them) until the answer.
//- A failure drops the numbers: old numbers are never shown as current.
//Returns { status: "loading" | "success" | "error", slots, error, readAt, reload }.
//`readAt` is the time of the last successful read (ms), also used to tell concluded slots.
export function useOccupancy(from, to) {
  const period = `${from}/${to}`;
  const [state, setState] = useState(INITIAL);
  const controllerRef = useRef(null);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setState((previous) =>
      previous.period === period && previous.status === "success"
        ? { ...previous, status: "loading" }
        : { ...INITIAL, period },
    );

    fetchOccupancy(from, to, { signal: controller.signal })
      .then((slots) => {
        if (controller.signal.aborted) return;
        setState({ period, status: "success", slots, error: null, readAt: Date.now() });
      })
      .catch((error) => {
        //Aborted because the period changed or the page closed: a newer request owns the state
        if (controller.signal.aborted) return;
        setState({ period, status: "error", slots: null, error, readAt: null });
      });
  }, [from, to, period]);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  //Until the effect runs, the state may still belong to the previous period: never show it
  const current = state.period === period ? state : { ...INITIAL, period };
  return { ...current, reload: load };
}
