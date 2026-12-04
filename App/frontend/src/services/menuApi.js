import { API_ORIGIN } from "../api/apiOrigin";

const API_BASE_URL = `${API_ORIGIN}/api/v1`;

//An error from the API keeps its HTTP status and code; a network failure has no status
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
 * Staff only (MH-02/MH-10): one slot with its tables and its menu (`null` when not defined yet).
 * @param {number} slotId
 */
export const fetchSlotWithMenu = async (slotId) => {
  const response = await fetch(`${API_BASE_URL}/slots/${slotId}`, {
    method: "GET",
    credentials: "include",
  });
  return handleResponse(response);
};

/**
 * Staff only (MH-10): saves the menu of one slot, only until the slot starts.
 * `null` (or an empty text) removes the menu. Returns `{ slotId, menu }` with the saved, trimmed text.
 * @param {number} slotId
 * @param {string|null} menu
 */
export const saveSlotMenu = async (slotId, menu) => {
  const response = await fetch(`${API_BASE_URL}/slots/${slotId}/menu`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ menu }),
  });
  return handleResponse(response);
};

/**
 * Staff only (MH-10): every different menu written so far, to reuse one,
 * as `[{ menu, lastSlot: { id, startAt } }]`, the most recently used first.
 */
export const fetchPreviousMenus = async () => {
  const response = await fetch(`${API_BASE_URL}/staff/menus`, {
    method: "GET",
    credentials: "include",
  });
  return handleResponse(response);
};
