import { MAX_DESTINATION_LENGTH, MAX_ROUTE_LENGTH, MAX_PASSAGE_POINTS, MAX_PASSAGE_POINT_LENGTH } from "./hikeFormat";
import { PARTY_INVALID_MESSAGE, isPartyInputMessage } from "./partyErrors";

const NETWORK_ERROR = "We could not reach the server. Check your connection and try again.";

//A 400 INVALID_INPUT names the field at the start of its message (e.g. "route must be between...")
const invalidInputField = (message = "") => {
  if (message.startsWith("destination")) {
    return ["destination", `The destination must have 1 to ${MAX_DESTINATION_LENGTH} characters.`];
  }
  if (message.startsWith("route")) {
    return ["route", `The route description must have 1 to ${MAX_ROUTE_LENGTH} characters.`];
  }
  if (message.startsWith("passagePoints") || message.startsWith("Each passage point")) {
    return ["passagePointsList", `The passage points are not valid: at most ${MAX_PASSAGE_POINTS}, each with 1 to ${MAX_PASSAGE_POINT_LENGTH} characters.`];
  }
  if (message.startsWith("expectedReturnAt must be after")) {
    return ["expectedReturnAt", "The expected return must be after the departure."];
  }
  if (message.startsWith("departureAt")) {
    return ["departureAt", "The departure date and time is not valid."];
  }
  if (message.startsWith("expectedReturnAt")) {
    return ["expectedReturnAt", "The expected return date and time is not valid."];
  }
  //MH-23: shown under the party section
  if (isPartyInputMessage(message)) return ["party", PARTY_INVALID_MESSAGE];
  return null;
};

/**
 * What to show for a failed POST /api/v1/hikes: an error next to a field, or one for the whole form.
 * `auth` tells the page to hand over to the login / password change pages.
 */
export const describeRegisterError = (err) => {
  if (err.code === "DEPARTURE_IN_PAST") {
    return { field: "departureAt", message: "The departure must be in the future." };
  }
  if (err.code === "RETURN_IN_PAST") {
    return { field: "expectedReturnAt", message: "The expected return must be in the future." };
  }
  //409: the new hike clashes with one already saved
  if (err.status === 409 && err.code === "OVERLAPPING_HIKE") {
    return {
      message:
        "You already have a hike registered at these times. Change the departure or the expected return, or check My hikes.",
    };
  }
  if (err.status === 401) return { auth: "login" };
  if (err.code === "PASSWORD_CHANGE_REQUIRED") return { auth: "password" };
  if (err.code === "FORBIDDEN_ROLE" || err.status === 403) {
    return { message: "Only hikers can register a hike." };
  }
  if (err.status === 400) {
    const mapped = invalidInputField(err.message);
    if (mapped) return { field: mapped[0], message: mapped[1] };
    return { message: "Some values are not valid. Check the form and try again." };
  }
  if (err.status === undefined) return { message: NETWORK_ERROR };
  if (err.status >= 500) {
    return { message: "Something went wrong on our side. Your hike has not been saved: please try again." };
  }
  //Any other refusal: the API explains why
  return { message: err.message || "Your hike could not be registered. Please try again." };
};

export const describeLoadError = (err) => {
  if (err.status === undefined) return "We could not load the proposed hikes.";
  if (err.status === 403) return "Only hikers can see the proposed hikes.";
  return "The proposed hikes are not available right now.";
};

//What to show when the list of the hiker's own hikes cannot be loaded (401 is handled by the page)
export const describeMyHikesError = (err) => {
  if (err.status === undefined) return NETWORK_ERROR;
  if (err.status === 403) return "Only hikers can see registered hikes.";
  if (err.status >= 500) return "Something went wrong on our side while loading your hikes.";
  return err.message || "Unable to load your hikes.";
};

//What to show when staff cannot load the active hikes (401 is handled by the page)
export const describeActiveHikesError = (err) => {
  if (err.status === undefined) return NETWORK_ERROR;
  if (err.status === 403) return "Only staff can see the active hikes.";
  if (err.status >= 500) return "Something went wrong on our side while loading the active hikes.";
  return err.message || "Unable to load the active hikes.";
};

/**
 * What to show when POST /api/v1/hikes/:id/complete fails.
 * `auth` tells the page to hand over to the login / password change pages.
 */
export const describeCompleteHikeError = (err) => {
  if (err.status === 401) return { auth: "login" };
  if (err.code === "PASSWORD_CHANGE_REQUIRED") return { auth: "password" };
  if (err.code === "FORBIDDEN_ROLE" || err.status === 403) {
    return { message: "Only hikers can mark a hike as completed." };
  }
  if (err.code === "HIKE_ALREADY_COMPLETED" || err.status === 409) {
    return { message: "This hike has already been marked as completed or cancelled." };
  }
  if (err.code === "HIKE_NOT_FOUND" || err.status === 404) {
    return { message: "This hike could not be found or does not belong to your account." };
  }
  if (err.status === 400) {
    return { message: "The selected hike is not valid." };
  }
  if (err.status === undefined) return { message: NETWORK_ERROR };
  if (err.status >= 500) {
    return { message: "Something went wrong on our side. Please try again." };
  }
  return { message: err.message || "Could not update the hike status. Please try again." };
};
