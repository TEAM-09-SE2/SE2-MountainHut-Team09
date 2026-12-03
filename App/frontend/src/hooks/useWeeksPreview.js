import { useEffect, useRef, useState } from "react";
import { getSlotsByDate } from "../api";
import { weekDays } from "../utils/weeks";

//Slots of the 7 days of a week, one request per day, in parallel
const loadWeek = (monday) =>
  Promise.all(weekDays(monday).map(async (date) => ({ date, slots: await getSlotsByDate(date) })));

//Loads weeks of slots for a preview; answers that arrive after a newer request are ignored.
//Each week is cached by its Monday, so changing the number of weeks only requests the new ones.
//The cache keeps the request itself, not only its result: a week still loading is never requested twice.
//Returns [preview, reload, retry]: retry() asks again only for the weeks that failed ("Try again");
//reload() forgets every cached week, for when the data on the server may have changed.
export function useWeeksPreview(mondays, enabled) {
  const [preview, setPreview] = useState({ state: "loading", weeks: [] });
  const request = useRef(0);
  const cache = useRef(new Map()); // Monday -> Promise of the days of that week
  const key = enabled ? mondays.join(",") : "";

  const cachedWeek = (monday) => {
    if (!cache.current.has(monday)) {
      const days = loadWeek(monday).catch((error) => {
        //A failed week is not kept: the next load asks for it again
        cache.current.delete(monday);
        throw error;
      });
      cache.current.set(monday, days);
    }
    return cache.current.get(monday);
  };

  const load = async () => {
    const requestId = ++request.current;
    if (!key) {
      setPreview({ state: "idle", weeks: [] });
      return;
    }
    setPreview({ state: "loading", weeks: [] });
    try {
      const weeks = await Promise.all(
        key.split(",").map(async (monday) => ({ monday, days: await cachedWeek(monday) })),
      );
      if (requestId === request.current) setPreview({ state: "success", weeks });
    } catch {
      if (requestId === request.current) setPreview({ state: "error", weeks: [] });
    }
  };

  const reload = () => {
    cache.current.clear();
    return load();
  };

  useEffect(() => {
    void load();
  }, [key]);

  return [preview, reload, load];
}
