import React from "react";
import { Users } from "lucide-react";
import { peopleLabel } from "../../utils/bookingFormat";
import { describeParty } from "../../utils/partyFormat";

//"1 person without details", "2 people without details"
export const withoutDetailsLabel = (count) => `${peopleLabel(count)} without details`;

/**
 * The people of a party: the hiker, the members with details, and how many have no details.
 * `party` comes from describeParty; `tone` is "light" on white cards, "dark" on the green panel.
 */
export function PartyPeople({ party, hikerName, tone = "light" }) {
  const row =
    tone === "dark"
      ? "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm text-white"
      : "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-800";
  const muted = tone === "dark" ? "text-emerald-100" : "text-slate-500";

  return (
    <ul className={tone === "dark" ? "space-y-2" : "space-y-1.5"}>
      <li className={row}>
        <span className="font-medium break-words min-w-0">{hikerName || "You"}</span>
        <span className={`text-xs ${muted}`}>you</span>
      </li>
      {party.members.map((member, index) => (
        <li key={`${index}-${member.name}`} className={row}>
          <span className="font-medium break-words min-w-0">{member.name}</span>
          {member.phone && <span className={`text-xs tabular-nums ${muted}`}>{member.phone}</span>}
        </li>
      ))}
      {party.withoutDetails > 0 && (
        <li className={`${row} italic`}>
          <span className={muted}>{withoutDetailsLabel(party.withoutDetails)}</span>
        </li>
      )}
    </ul>
  );
}

//The party of a registered hike (confirmation page and "My hikes")
export default function HikeParty({ hike, hikerName }) {
  const party = describeParty({ partySize: hike.partySize ?? null, members: hike.partyMembers ?? [] });

  return (
    <section aria-label="Party" data-testid="hike-party">
      <h3 className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase mb-1.5 inline-flex items-center gap-1">
        <Users className="w-3.5 h-3.5" aria-hidden="true" /> Party
        {party.size !== null && <span> · {peopleLabel(party.size)}</span>}
      </h3>
      {party.size === null ? (
        <p className="text-sm text-slate-500">Party size not given</p>
      ) : (
        <PartyPeople party={party} hikerName={hikerName} />
      )}
    </section>
  );
}
