import { useEffect, useRef, useState } from "react";
import { getReservationsByDate, getSlotsByDate } from "../api";
import { weekDays } from "../utils/weeks";

//Number of bookings of each slot, by status, from the bookings of a day
function countBookings(reservations) {
  const bySlot = new Map();
  for (const reservation of reservations) {
    const counts = bySlot.get(reservation.slot.id) ?? { confirmed: 0, cancelled: 0 };
    if (reservation.status === "cancelled") counts.cancelled += 1;
    else counts.confirmed += 1;
    bySlot.set(reservation.slot.id, counts);
  }
  return bySlot;
}

//Slots of a day; withBookings also adds to each slot its bookings of every status
async function loadDay(date, withBookings) {
  if (!withBookings) return { date, slots: await getSlotsByDate(date) };
  const [slots, reservations] = await Promise.all([getSlotsByDate(date), getReservationsByDate(date)]);
  const bookings = countBookings(reservations);
  return {
    date,
    slots: slots.map((slot) => ({ ...slot, bookings: bookings.get(slot.id) ?? { confirmed: 0, cancelled: 0 } })),
  };
}

//The 7 days of a week, in parallel
const loadWeek = (monday, withBookings) => Promise.all(weekDays(monday).map((date) => loadDay(date, withBookings)));

//Loads weeks of slots for a preview; answers that arrive after a newer request are ignored.
//Each week is cached by its Monday, so changing the number of weeks only requests the new ones.
//The cache keeps the request itself, not only its result: a week still loading is never requested twice.
//withBookings: also load the bookings of every status (GET /reservations), needed for the weeks to fill.
//Returns [preview, reload, retry]: retry() asks again only for the weeks that failed ("Try again");
//reload() forgets every cached week, for when the data on the server may have changed.
export function useWeeksPreview(mondays, enabled, { withBookings = false } = {}) {
  const [preview, setPreview] = useState({ state: "loading", weeks: [] });
  const request = useRef(0);
  const cache = useRef(new Map()); // Monday -> Promise of the days of that week
  const key = enabled ? mondays.join(",") : "";

  const cachedWeek = (monday) => {
    if (!cache.current.has(monday)) {
      const days = loadWeek(monday, withBookings).catch((error) => {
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
