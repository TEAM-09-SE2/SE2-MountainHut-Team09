import { API_ORIGIN } from "../api/apiOrigin";

const API_BASE_URL = `${API_ORIGIN}/api/v1`;

//Same error shape as the other services: `status` and `code` come from the API ({ error, message })
const handleResponse = async (response) => {
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.message || "An unexpected error occurred.");
    error.status = response.status;
    error.code = data?.error || "UNKNOWN_ERROR";
    throw error;
  }

  return data;
};

/**
 * The predefined hikes the hiker can start from (a fixed list, ordered by destination).
 */
export const fetchPredefinedHikes = async () => {
  const response = await fetch(`${API_BASE_URL}/predefined-hikes`, {
    method: "GET",
    credentials: "include",
  });
  return handleResponse(response);
};

/**
 * Registers a planned hike for the logged-in hiker.
 * @param {{
 *   destination: string,
 *   route: string,
 *   passagePoints?: string[],
 *   departureAt: string,
 *   expectedReturnAt: string,
 *   partySize?: number | null,
 *   partyMembers?: { firstName: string, lastName: string, phone?: string | null }[]
 * }} hike - times in ISO 8601 with an offset; the party is optional (MH-23)
 */
export const registerHike = async (hike) => {
  const response = await fetch(`${API_BASE_URL}/hikes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(hike),
  });
  return handleResponse(response);
};

/**
 * The hikes registered by the logged-in hiker, latest departure first.
 */
export const fetchMyHikes = async () => {
  const response = await fetch(`${API_BASE_URL}/me/hikes`, {
    method: "GET",
    credentials: "include",
  });
  return handleResponse(response);
};

/**
 * Staff only (MH-21): the hikes in progress of all hikers, earliest expected return first.
 * @param {{ signal?: AbortSignal }} [options] cancels the request when aborted
 */
export const fetchActiveHikes = async ({ signal } = {}) => {
  const response = await fetch(`${API_BASE_URL}/staff/hikes/active`, {
    method: "GET",
    credentials: "include",
    signal,
  });
  return handleResponse(response);
};

/**
 * Replaces the party of one of the hiker's hikes, until its departure (MH-23).
 * Both fields are the whole party: a missing one would be cleared.
 * @param {number} hikeId
 * @param {{
 *   partySize: number | null,
 *   partyMembers: { firstName: string, lastName: string, phone: string | null }[]
 * }} party
 */
export const updateHikeParty = async (hikeId, party) => {
  const response = await fetch(`${API_BASE_URL}/hikes/${encodeURIComponent(hikeId)}/party`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(party),
  });
  return handleResponse(response);
};

/**
 * Marks a registered hike as safely completed (or cancels it if before departure).
 * @param {number|string} hikeId
 */
export const completeHike = async (hikeId) => {
  const response = await fetch(`${API_BASE_URL}/hikes/${hikeId}/complete`, {
    method: "POST",
    credentials: "include",
  });
  return handleResponse(response);
};
