import { useCallback, useState } from "react";
import { EMPTY_PARTY, hasPartyErrors, validateParty } from "../utils/partyFormat";

const MEMBER_FIELDS = ["firstName", "lastName", "phone"];

//The ids of the fields of the party editor, so a page can move the focus to the first wrong one
export const PARTY_SIZE_ID = "party-size";
export const memberFieldId = (key, field) => `party-${key}-${field}`;

/**
 * State of the party editor (MH-23), shared by the hike form and the "Edit party" dialog.
 * A field shows its error once the hiker left it, or after `revealAll()` (a failed save); a member
 * added later starts without errors. The rule on the number of members is shown at once, so the
 * hiker sees it as soon as they lower the number of people.
 */
export default function usePartyForm(initialParty = EMPTY_PARTY) {
  const [party, setParty] = useState(initialParty);
  const [touched, setTouched] = useState({});

  const errors = validateParty(party);
  const visibleErrors = {
    partySize: touched[PARTY_SIZE_ID] ? errors.partySize : undefined,
    partyLimit: errors.partyLimit,
    members: Object.fromEntries(
      party.members.map((member) => [
        member.key,
        Object.fromEntries(
          MEMBER_FIELDS.filter((field) => touched[memberFieldId(member.key, field)]).map((field) => [
            field,
            errors.members?.[member.key]?.[field],
          ]),
        ),
      ]),
    ),
  };

  const touch = useCallback((id) => setTouched((current) => ({ ...current, [id]: true })), []);

  //Shows every error and returns the id of the first wrong field, or null when the party is valid
  const revealAll = () => {
    const all = { [PARTY_SIZE_ID]: true };
    for (const member of party.members) {
      for (const field of MEMBER_FIELDS) all[memberFieldId(member.key, field)] = true;
    }
    setTouched((current) => ({ ...current, ...all }));

    if (!hasPartyErrors(errors)) return null;
    if (errors.partySize || errors.partyLimit) return PARTY_SIZE_ID;
    for (const member of party.members) {
      const field = MEMBER_FIELDS.find((name) => errors.members?.[member.key]?.[name]);
      if (field) return memberFieldId(member.key, field);
    }
    return PARTY_SIZE_ID;
  };

  const reset = (next = EMPTY_PARTY) => {
    setParty(next);
    setTouched({});
  };

  return { party, setParty, errors, visibleErrors, touch, revealAll, reset };
}
