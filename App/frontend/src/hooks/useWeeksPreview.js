import { useEffect, useRef, useState } from "react";
import { getSlotsByDate } from "../api";
import { weekDays } from "../utils/weeks";

//Slots of every day of the given weeks, with one request per day, all in parallel
async function loadWeeks(mondays) {
  return Promise.all(
    mondays.map(async (monday) => ({
      monday,
      days: await Promise.all(weekDays(monday).map(async (date) => ({ date, slots: await getSlotsByDate(date) }))),
    })),
  );
}
//Loads weeks of slots for a preview; answers that arrive after a newer request are ignored
export function useWeeksPreview(mondays, enabled) {
  const [preview, setPreview] = useState({ state: "loading", weeks: [] });
  const request = useRef(0);
  const key = enabled ? mondays.join(",") : "";

  const load = async () => {
    const requestId = ++request.current;
    if (!key) {
      setPreview({ state: "idle", weeks: [] });
      return;
    }
    setPreview({ state: "loading", weeks: [] });
    try {
      const weeks = await loadWeeks(key.split(","));
      if (requestId === request.current) setPreview({ state: "success", weeks });
    } catch {
      if (requestId === request.current) setPreview({ state: "error", weeks: [] });
    }
  };

  useEffect(() => {
    void load();
  }, [key]);

  return [preview, load];
}
