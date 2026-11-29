//MH-10: what to tell the staff when a menu request fails.
//`saving` adds that the menu was not saved, so a failure never looks like a success.
export function describeMenuError(err, { saving = false } = {}) {
  const notSaved = saving ? ", so the menu was not saved" : "";

  //No HTTP status: the request never reached the API
  if (err.status === undefined) {
    return {
      message: `We could not reach the server${notSaved}. Check your connection and try again.`,
      retry: true,
    };
  }
  if (err.status === 401) {
    return {
      message: saving
        ? "Your session has expired, so the menu was not saved. Copy your text, then log in again."
        : "Your session has expired. Log in again to manage the menus.",
      login: true,
    };
  }
  if (err.status === 403) {
    return { message: "Only employees and the warden can manage menus." };
  }
  if (err.code === "SLOT_STARTED") {
    return {
      message: "This slot has already started, so its menu can no longer be changed.",
      started: true,
    };
  }
  if (err.code === "SLOT_NOT_FOUND") {
    return {
      message: `This slot no longer exists${notSaved}. Reload the day to see its current slots.`,
      missing: true,
    };
  }
  if (err.status === 400 && saving) {
    return {
      message:
        "The menu was not saved: it is longer than 5,000 characters or contains characters that cannot be saved.",
    };
  }
  if (err.status >= 500) {
    return {
      message: `Something went wrong on our side${notSaved}. Please try again.`,
      retry: true,
    };
  }
  return {
    message: err.message || "Something went wrong. Please try again.",
    retry: true,
  };
}
