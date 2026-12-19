//Turns a failed occupancy request into a message for the staff and the action to offer
//(retry, log in again, change the password, or go back to today).

//`retry`: trying again may help; `login`: the session expired; `changePassword`: the temporary
//password must be changed first; `today`: the period itself was refused.
export function describeOccupancyError(err) {
  if (err?.code === "TIMEOUT") {
    return { message: "The server took too long to answer. Try again in a moment.", retry: true };
  }
  //No HTTP status: the request never reached the API
  if (err?.status === undefined) {
    return {
      message: "We could not reach the server. Check your connection and try again.",
      retry: true,
    };
  }
  if (err.status === 401) {
    return { message: "Your session has expired. Log in again to see the occupancy.", login: true };
  }
  if (err.code === "PASSWORD_CHANGE_REQUIRED") {
    return {
      message: "Change your temporary password before you can see the occupancy.",
      changePassword: true,
    };
  }
  if (err.status === 403) {
    return { message: "Only employees and the warden can see the occupancy of the slots." };
  }
  if (err.status === 400) {
    return {
      message: "This period cannot be shown. Go back to today and choose a day or a week again.",
      today: true,
    };
  }
  if (err.code === "INVALID_RESPONSE") {
    return { message: "The server sent numbers we could not read. Please try again.", retry: true };
  }
  return { message: "Something went wrong on our side. Please try again.", retry: true };
}
