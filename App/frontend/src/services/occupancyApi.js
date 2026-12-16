//API client of the occupancy page: reads the booked and free seats of the slots of a period
//from GET /api/v1/staff/occupancy. It stops a request that takes too long, can be cancelled by the
//caller, and turns an answer that does not match the API contract into an error.
import { API_ORIGIN } from "../api/apiOrigin";

const API_BASE_URL = `${API_ORIGIN}/api/v1`;

//A request that takes longer than this is stopped and reported as a timeout
export const OCCUPANCY_TIMEOUT_MS = 15000;

const apiError = (message, { status, code }) => {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
};

const isCount = (value) => Number.isInteger(value) && value >= 0;

const isValidTable = (table) =>
  table !== null &&
  typeof table === "object" &&
  Number.isInteger(table.tableNumber) &&
  isCount(table.seats) &&
  isCount(table.bookedSeats) &&
  Number.isInteger(table.freeSeats);

const isValidSlot = (slot) =>
  slot !== null &&
  typeof slot === "object" &&
  Number.isInteger(slot.id) &&
  typeof slot.startAt === "string" &&
  !Number.isNaN(Date.parse(slot.startAt)) &&
  typeof slot.endAt === "string" &&
  !Number.isNaN(Date.parse(slot.endAt)) &&
  isCount(slot.totalSeats) &&
  isCount(slot.bookedSeats) &&
  Number.isInteger(slot.freeSeats) &&
  isCount(slot.reservationCount) &&
  Array.isArray(slot.tables) &&
  slot.tables.every(isValidTable);

//The page shows numbers to prepare meals: an answer that does not match the contract is an error,
//never a half-drawn grid
const parseOccupancy = (data) => {
  if (!Array.isArray(data) || !data.every(isValidSlot)) {
    throw apiError("The server sent an unexpected answer.", {
      status: 200,
      code: "INVALID_RESPONSE",
    });
  }
  return data;
};

const readError = async (response) => {
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return apiError(data?.message || "An unexpected error occurred.", {
    status: response.status,
    code: data?.error || "UNKNOWN_ERROR",
  });
};

/**
 * Staff only: booked and free seats of every slot that starts between two days, in hut time.
 * `from` and `to` are YYYY-MM-DD, `to` included, at most 31 days apart.
 * Returns `[{ id, startAt, endAt, totalSeats, bookedSeats, freeSeats, reservationCount,
 * tables: [{ tableNumber, seats, bookedSeats, freeSeats }] }]`, ordered by start and then by id.
 *
 * Errors keep the HTTP status and the API code. A request that never reached the API has no status;
 * code `TIMEOUT` when it took too long. An aborted request (`signal`) rejects with an `AbortError`.
 * @param {string} from
 * @param {string} to
 * @param {{ signal?: AbortSignal, timeoutMs?: number }} [options]
 */
export const fetchOccupancy = async (from, to, { signal, timeoutMs = OCCUPANCY_TIMEOUT_MS } = {}) => {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const abortFromCaller = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener("abort", abortFromCaller);

  const query = new URLSearchParams({ from, to });
  try {
    const response = await fetch(`${API_BASE_URL}/staff/occupancy?${query}`, {
      method: "GET",
      credentials: "include",
      signal: controller.signal,
    });
    if (!response.ok) throw await readError(response);

    let data;
    try {
      data = await response.json();
    } catch {
      data = undefined;
    }
    return parseOccupancy(data);
  } catch (error) {
    if (timedOut) {
      throw apiError("The server took too long to answer.", { status: undefined, code: "TIMEOUT" });
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abortFromCaller);
  }
};
