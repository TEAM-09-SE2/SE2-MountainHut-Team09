import React from "react";
import { peopleLabel } from "../../utils/bookingFormat";
import { describeParty } from "../../utils/partyFormat";
import { PartyPeople } from "./HikeParty";

//"Who is going": the party as it will be saved, next to the hike form (MH-23)
export default function PartySummaryPanel({ party, hikerName }) {
  const summary = describeParty(party);

  return (
    <section
      aria-labelledby="party-summary-title"
      data-testid="party-summary"
      className="rounded-2xl bg-emerald-900 p-5 sm:p-6 text-white"
    >
      <h2 id="party-summary-title" className="text-xs font-semibold tracking-wider uppercase text-emerald-200">
        Who is going
      </h2>
      {summary.size === null ? (
        <>
          <p className="mt-2 text-xl font-bold">Not given</p>
          <p className="mt-1 text-sm text-emerald-100">
            The party is optional: add the number of people, and the members you know, if you can.
          </p>
        </>
      ) : (
        <>
          <p className="mt-2 mb-3 text-xl font-bold">{peopleLabel(summary.size)}</p>
          <PartyPeople party={summary} hikerName={hikerName} tone="dark" />
        </>
      )}
    </section>
  );
}
