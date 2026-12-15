import { API_ORIGIN } from "../api/apiOrigin";

const API_BASE_URL = `${API_ORIGIN}/api/v1/staff`;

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
 * Staff only (MH-24): the latest missing alert of each hike still missing, then the return
 * alerts of the last 24 hours. Each alert has `id`, `kind` ("missing" or "returned"),
 * `hoursLate` (2 to 6, null for a return alert), `createdAt` and the `hike`.
 */
export const fetchHikeAlerts = async () => {
  const response = await fetch(`${API_BASE_URL}/hike-alerts`, {
    method: "GET",
    credentials: "include",
  });
  return handleResponse(response);
};
