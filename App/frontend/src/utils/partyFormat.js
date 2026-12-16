import { charCount } from "./hikeFormat";

//Same limits as the API (MH-23): the party size has no upper limit besides the API's integers
export const MAX_PARTY_SIZE = 2147483647;
export const MAX_MEMBER_NAME_LENGTH = 100;
export const MAX_MEMBER_PHONE_LENGTH = 10;

const PARTY_SIZE_REGEX = /^\d+$/;
const PHONE_REGEX = /^\d+$/;

//Each member gets a key of its own, so its fields and errors follow it when another one is removed
let lastMemberKey = 0;
const newMemberKey = () => {
  lastMemberKey += 1;
  return `member-${lastMemberKey}`;
};

/**
 * The party as the form holds it: `partySize` is the text of the field ("" = the hiker didn't say),
 * `members` the other people whose details the hiker knows (the hiker is not one of them).
 */
export const EMPTY_PARTY = { partySize: "", members: [] };

export const newMember = () => ({ key: newMemberKey(), firstName: "", lastName: "", phone: "" });

//The party of a saved hike, to edit it
export const partyFromHike = (hike) => ({
  partySize: hike.partySize == null ? "" : String(hike.partySize),
  members: (hike.partyMembers ?? []).map((member) => ({
    key: newMemberKey(),
    firstName: member.firstName ?? "",
    lastName: member.lastName ?? "",
    phone: member.phone ?? "",
  })),
});

/**
 * The number in the party size field: null when empty, NaN when it is not a whole number from 1
 * to MAX_PARTY_SIZE.
 */
export const parsePartySize = (value) => {
  const text = String(value ?? "").trim();
  if (text === "") return null;
  if (!PARTY_SIZE_REGEX.test(text)) return Number.NaN;
  const size = Number(text);
  return size >= 1 && size <= MAX_PARTY_SIZE ? size : Number.NaN;
};

//How many members can be listed: everybody but the hiker. Null when the size is missing or wrong.
export const memberLimit = (partySize) => {
  const size = parsePartySize(partySize);
  return Number.isNaN(size) || size === null ? null : size - 1;
};

const validateName = (value, label) => {
  const count = charCount(value);
  if (count === 0) return `Enter the ${label}.`;
  if (count > MAX_MEMBER_NAME_LENGTH) {
    return `The ${label} can have at most ${MAX_MEMBER_NAME_LENGTH} characters.`;
  }
  if (String(value).includes("\u0000")) return `The ${label} contains characters that are not allowed.`;
  return null;
};

//Same rule as the phone of the registration form: digits only, at most 10
const validatePhone = (value) => {
  const phone = String(value ?? "").trim();
  if (phone === "") return null;
  if (!PHONE_REGEX.test(phone)) return "The phone number can only contain digits.";
  if (phone.length > MAX_MEMBER_PHONE_LENGTH) {
    return `The phone number can have at most ${MAX_MEMBER_PHONE_LENGTH} digits.`;
  }
  return null;
};

/**
 * Same rules as POST /api/v1/hikes and PUT /api/v1/hikes/:id/party. Returns only what is wrong:
 * - `partySize`: the field is not a whole number from 1 up;
 * - `partyLimit`: the members don't fit the party (more than size - 1, or members without a size);
 * - `members`: by member key, an object with the message of each wrong field.
 */
export const validateParty = (party) => {
  const errors = {};
  const size = parsePartySize(party.partySize);

  if (Number.isNaN(size)) {
    errors.partySize = "Enter a whole number, at least 1 (1 if you are going alone).";
  } else if (size === null && party.members.length > 0) {
    errors.partyLimit = "Enter how many people are going, or remove the members you listed.";
  } else if (size !== null && party.members.length > size - 1) {
    const max = size - 1;
    errors.partyLimit =
      max === 0
        ? "With 1 person you are going alone: remove the members or increase the number of people."
        : `With ${size} people, you included, you can list at most ${max} ${
            max === 1 ? "member" : "members"
          }. Increase the number of people or remove a member.`;
  }

  const members = {};
  for (const member of party.members) {
    const memberErrors = {};
    const firstName = validateName(member.firstName, "first name");
    const lastName = validateName(member.lastName, "last name");
    const phone = validatePhone(member.phone);
    if (firstName) memberErrors.firstName = firstName;
    if (lastName) memberErrors.lastName = lastName;
    if (phone) memberErrors.phone = phone;
    if (Object.keys(memberErrors).length > 0) members[member.key] = memberErrors;
  }
  if (Object.keys(members).length > 0) errors.members = members;

  return errors;
};

export const hasPartyErrors = (errors) =>
  Boolean(errors.partySize || errors.partyLimit || errors.members);

//The party part of the request body: both fields are always sent, so the PUT never clears one by mistake
export const toPartyPayload = (party) => {
  const size = parsePartySize(party.partySize);
  return {
    partySize: Number.isNaN(size) ? null : size,
    partyMembers: party.members.map((member) => ({
      firstName: member.firstName.trim(),
      lastName: member.lastName.trim(),
      phone: member.phone.trim() === "" ? null : member.phone.trim(),
    })),
  };
};

//The party fields of POST /api/v1/hikes: left out when the hiker gave nothing (missing = not given)
export const toRegisterPartyPayload = (party) => {
  const payload = toPartyPayload(party);
  return payload.partySize === null && payload.partyMembers.length === 0 ? {} : payload;
};

//True when the hiker typed something about the party
export const isPartyDirty = (party) => party.partySize.trim() !== "" || party.members.length > 0;

//True when two parties would be saved the same way (keys and spaces don't count)
export const samePartyPayload = (a, b) =>
  JSON.stringify(toPartyPayload(a)) === JSON.stringify(toPartyPayload(b));

/**
 * The people of a party for the summaries: `members` with at least a name, `withoutDetails` the
 * people counted in the size but not listed. Null `size` when the hiker didn't say.
 */
export const describeParty = ({ partySize, members }) => {
  const size = typeof partySize === "number" ? partySize : parsePartySize(partySize);
  const named = members
    .map((member) => ({
      name: `${member.firstName ?? ""} ${member.lastName ?? ""}`.trim(),
      phone: String(member.phone ?? "").trim(),
    }))
    .filter((member) => member.name !== "");
  if (size === null || Number.isNaN(size)) return { size: null, members: named, withoutDetails: 0 };
  return { size, members: named, withoutDetails: Math.max(size - 1 - named.length, 0) };
};

//The party of a saved hike can be changed until the departure, if it was not completed or cancelled
export const canEditParty = (hike, now = new Date()) =>
  !hike.completedAt && new Date(hike.departureAt).getTime() > now.getTime();
