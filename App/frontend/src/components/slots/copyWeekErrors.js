import { ApiError } from "../../api/ApiError";

//Turns an error of POST /slots/copy-week into a message, and the part of the form it refers to (if any)
export const ERROR_MESSAGES = {
  NO_SLOTS_IN_SOURCE_WEEK: { field: "source", message: "The week to copy from has no time slots: choose another one." },
  TARGET_WEEK_HAS_RESERVATIONS: {
    field: "target",
    message:
      "A time slot in the weeks to fill has bookings, possibly cancelled ones (they are kept as history), so its week cannot be replaced. Fill fewer weeks or another week. Nothing was changed.",
  },
  SLOT_OVERLAP: {
    field: "target",
    message:
      "A copied time slot would overlap an existing slot just outside the weeks to fill (e.g. a late Sunday slot that ends on Monday). Change that slot or fill fewer weeks. Nothing was changed.",
  },
  TARGET_WEEK_NOT_VALID: {
    field: "target",
    message: "The weeks to fill must start after today and must not include the week to copy from.",
  },
  NOT_AUTHENTICATED: { field: null, message: "Your session has expired: log in again to copy the week." },
  FORBIDDEN_ROLE: { field: null, message: "Only staff can copy a weekly schedule." },
};

export function copyWeekErrorMessage(error) {
  if (!(error instanceof ApiError)) {
    return { field: null, message: "Could not reach the server. Nothing was changed: try again." };
  }
  if (ERROR_MESSAGES[error.code]) return ERROR_MESSAGES[error.code];
  if (error.status >= 500) {
    return { field: null, message: "Something went wrong on the server. Nothing was changed: try again later." };
  }
  return { field: null, message: error.message || "The week could not be copied. Nothing was changed." };
}
