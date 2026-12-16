import { MAX_MEMBER_NAME_LENGTH, MAX_MEMBER_PHONE_LENGTH } from "./partyFormat";

const PARTY_MESSAGE_PREFIXES = [
  "partySize",
  "partyMembers",
  "Each party member",
  "Unknown field in party member",
  "firstName",
  "lastName",
  "Phone number",
];

//The 400 INVALID_INPUT messages of the API about the party start with the field they are about
export const isPartyInputMessage = (message = "") =>
  PARTY_MESSAGE_PREFIXES.some((prefix) => message.startsWith(prefix));

export const PARTY_INVALID_MESSAGE = `The party is not valid: members need a number of people (at most that number minus one), a first and last name of 1 to ${MAX_MEMBER_NAME_LENGTH} characters, and a phone of at most ${MAX_MEMBER_PHONE_LENGTH} digits.`;

const NETWORK_ERROR = "We could not reach the server. The party has not been saved: check your connection and try again.";

/**
 * What to show for a failed PUT /api/v1/hikes/:id/party.
 * `final` means the party of this hike can no longer be changed: the page reloads the list.
 * `auth` tells the page to hand over to the login / password change pages.
 */
export const describePartyUpdateError = (err) => {
  if (err.status === 401) return { auth: "login" };
  if (err.code === "PASSWORD_CHANGE_REQUIRED") return { auth: "password" };
  if (err.code === "DEPARTURE_IN_PAST" || err.status === 422) {
    return { final: true, message: "This hike has already started, so its party can no longer be changed." };
  }
  if (err.code === "HIKE_ALREADY_COMPLETED" || err.status === 409) {
    return {
      final: true,
      message: "This hike has been completed or cancelled, so its party can no longer be changed.",
    };
  }
  if (err.code === "HIKE_NOT_FOUND" || err.status === 404) {
    return { final: true, message: "We could not find this hike among your hikes." };
  }
  if (err.status === 403) return { message: "Only hikers can change the party of a hike." };
  if (err.status === 400) {
    return {
      message: isPartyInputMessage(err.message)
        ? PARTY_INVALID_MESSAGE
        : "Some values are not valid. Check the party and try again.",
    };
  }
  if (err.status === undefined) return { message: NETWORK_ERROR };
  if (err.status >= 500) {
    return { message: "Something went wrong on our side. The party has not been saved: please try again." };
  }
  return { message: err.message || "The party could not be saved. Please try again." };
};
