import { ApiError } from "./ApiError";
import { API_ORIGIN } from "./apiOrigin";
import { fetchStaffReservations } from "../services/reservationApi";

const API_BASE_URL = `${API_ORIGIN}/api/v1`;

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include", // JWT is stored in the "token" cookie
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok)
    throw new ApiError(
      res.status,
      body?.error,
      body?.message ?? "Request failed",
    );
  return body;
}

export const getSlotsByDate = (date) => request(`/slots?date=${date}`);
export const getSlot = (id) => request(`/slots/${id}`);
export const createSlot = (payload) =>
  request("/slots", { method: "POST", body: JSON.stringify(payload) });
//MH-09: copy the slots of a week (with their tables) into one or more following weeks
export const copyWeek = (payload) =>
  request("/slots/copy-week", { method: "POST", body: JSON.stringify(payload) });
//MH-09: bookings of every status (cancelled ones too) of the slots that start on a day, staff only (MH-05 endpoint)
export const getReservationsByDate = (date) => fetchStaffReservations({ date });
