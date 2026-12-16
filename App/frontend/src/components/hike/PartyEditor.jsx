import React, { useEffect, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { PARTY_SIZE_ID, memberFieldId } from "../../hooks/usePartyForm";
import { MAX_PARTY_SIZE, memberLimit, newMember, parsePartySize } from "../../utils/partyFormat";

const ADD_MEMBER_ID = "add-party-member";

function MemberInput({ id, label, value, onChange, onBlur, error, disabled, inputMode, placeholder }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        disabled={disabled}
        inputMode={inputMode}
        placeholder={placeholder}
        autoComplete="off"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`w-full px-3 py-2 bg-white border ${
          error
            ? "border-red-400 focus:ring-red-400"
            : "border-slate-200 focus:border-emerald-600 focus:ring-emerald-600"
        } rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-opacity-20 disabled:bg-slate-50`}
      />
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The party of a hike (MH-23): how many people are going, the hiker included, and the other
 * members whose details the hiker knows. Both are optional; members need a number of people,
 * and can be at most that number minus one.
 * `errors` are the visible errors of usePartyForm, `onBlur(id)` gets the id of the field left.
 */
export default function PartyEditor({ party, onChange, errors, onBlur, disabled = false, formError }) {
  //After an add or a remove: the member key whose first name gets the focus, or another field id
  const [focusTarget, setFocusTarget] = useState(null);

  const size = parsePartySize(party.partySize);
  const limit = memberLimit(party.partySize);
  const count = party.members.length;
  const left = limit === null ? 0 : Math.max(limit - count, 0);
  const canAdd = !disabled && limit !== null && count < limit;
  const sizeError = errors.partySize || errors.partyLimit;

  useEffect(() => {
    if (!focusTarget) return;
    const target =
      document.getElementById(memberFieldId(focusTarget, "firstName")) ??
      document.getElementById(focusTarget);
    target?.focus();
    setFocusTarget(null);
  }, [focusTarget]);

  const setSize = (value) => onChange({ ...party, partySize: value });
  const decrease = () => {
    if (Number.isInteger(size) && size > 1) setSize(String(size - 1));
  };
  const increase = () => {
    if (!Number.isInteger(size)) setSize("1");
    else if (size < MAX_PARTY_SIZE) setSize(String(size + 1));
  };

  const updateMember = (key, field, value) =>
    onChange({
      ...party,
      members: party.members.map((member) => (member.key === key ? { ...member, [field]: value } : member)),
    });
  const addMember = () => {
    const member = newMember();
    onChange({ ...party, members: [...party.members, member] });
    setFocusTarget(member.key);
  };
  const removeMember = (index) => {
    const members = party.members.filter((_, i) => i !== index);
    onChange({ ...party, members });
    //The next member, else the previous one, else "Add a member" (or the number when it is disabled)
    const next = members[Math.min(index, members.length - 1)];
    const addStillWorks = limit !== null && members.length < limit;
    setFocusTarget(next?.key ?? (addStillWorks ? ADD_MEMBER_ID : PARTY_SIZE_ID));
  };

  let membersStatus;
  if (limit === null) {
    membersStatus = "Enter how many people are going to add the members you know.";
  } else if (limit === 0) {
    membersStatus = "You are going alone: there are no other members to add.";
  } else if (count >= limit) {
    membersStatus = "You have listed everybody in the party.";
  }

  return (
    <div>
      <div className="mb-5">
        <label
          htmlFor={PARTY_SIZE_ID}
          className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
        >
          How many people are going, you included?
        </label>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div
            className={`inline-flex items-stretch rounded-xl border bg-white ${
              sizeError ? "border-red-400" : "border-slate-200"
            }`}
          >
            <button
              type="button"
              onClick={decrease}
              disabled={disabled || !Number.isInteger(size) || size <= 1}
              aria-label="One person less"
              aria-controls={PARTY_SIZE_ID}
              className="cursor-pointer px-3 text-emerald-800 hover:bg-emerald-50 rounded-l-xl transition-colors disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
            >
              <Minus className="w-4 h-4" aria-hidden="true" />
            </button>
            <input
              id={PARTY_SIZE_ID}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={party.partySize}
              onChange={(e) => setSize(e.target.value)}
              onBlur={() => onBlur(PARTY_SIZE_ID)}
              disabled={disabled}
              placeholder="Not given"
              aria-invalid={Boolean(sizeError)}
              aria-describedby={`${PARTY_SIZE_ID}-help ${PARTY_SIZE_ID}-error`}
              className="w-24 py-2.5 text-center text-sm font-semibold text-slate-900 placeholder:font-normal placeholder-slate-400 border-x border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-opacity-20 disabled:bg-slate-50"
            />
            <button
              type="button"
              onClick={increase}
              disabled={disabled || (Number.isInteger(size) && size >= MAX_PARTY_SIZE)}
              aria-label="One person more"
              aria-controls={PARTY_SIZE_ID}
              className="cursor-pointer px-3 text-emerald-800 hover:bg-emerald-50 rounded-r-xl transition-colors disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          {party.partySize !== "" && (
            <button
              type="button"
              onClick={() => {
                setSize("");
                setFocusTarget(PARTY_SIZE_ID);
              }}
              disabled={disabled}
              className="cursor-pointer text-sm font-medium text-emerald-800 hover:underline disabled:opacity-50 disabled:cursor-not-allowed disabled:no-underline"
            >
              Don&apos;t say
            </button>
          )}
        </div>
        <p id={`${PARTY_SIZE_ID}-help`} className="mt-1 text-xs text-slate-500">
          1 if you are going alone. Don&apos;t know yet? Leave it empty with &quot;Don&apos;t say&quot;.
        </p>
        <div id={`${PARTY_SIZE_ID}-error`} aria-live="polite">
          {sizeError && <p className="mt-1 text-xs text-red-600">{sizeError}</p>}
        </div>
      </div>

      <fieldset aria-describedby="party-members-help">
        <legend className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
          Members you know
          {limit !== null && limit > 0 && (
            <span className="normal-case font-normal text-slate-500">
              {" "}
              · {count} of {limit} possible
            </span>
          )}
        </legend>
        <p id="party-members-help" className="text-xs text-slate-500 mb-3">
          The other people going with you. First and last name are required, the phone is optional.
        </p>

        {count > 0 && (
          <ol className="space-y-3 mb-3">
            {party.members.map((member, index) => {
              const memberErrors = errors.members?.[member.key] ?? {};
              const name = `${member.firstName} ${member.lastName}`.trim();
              return (
                <li key={member.key}>
                  <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <legend className="sr-only">Member {index + 1}</legend>
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-start">
                      <MemberInput
                        id={memberFieldId(member.key, "firstName")}
                        label="First name *"
                        value={member.firstName}
                        onChange={(e) => updateMember(member.key, "firstName", e.target.value)}
                        onBlur={() => onBlur(memberFieldId(member.key, "firstName"))}
                        error={memberErrors.firstName}
                        disabled={disabled}
                        placeholder="e.g. Marco"
                      />
                      <MemberInput
                        id={memberFieldId(member.key, "lastName")}
                        label="Last name *"
                        value={member.lastName}
                        onChange={(e) => updateMember(member.key, "lastName", e.target.value)}
                        onBlur={() => onBlur(memberFieldId(member.key, "lastName"))}
                        error={memberErrors.lastName}
                        disabled={disabled}
                        placeholder="e.g. Neri"
                      />
                      <MemberInput
                        id={memberFieldId(member.key, "phone")}
                        label="Phone · optional"
                        value={member.phone}
                        onChange={(e) => updateMember(member.key, "phone", e.target.value)}
                        onBlur={() => onBlur(memberFieldId(member.key, "phone"))}
                        error={memberErrors.phone}
                        disabled={disabled}
                        inputMode="tel"
                        placeholder="e.g. 3337654321"
                      />
                      <button
                        type="button"
                        onClick={() => removeMember(index)}
                        disabled={disabled}
                        aria-label={`Remove ${name || `member ${index + 1}`}`}
                        className="cursor-pointer justify-self-start sm:mt-5 inline-flex items-center gap-1 rounded-lg px-2 py-2 text-sm text-slate-600 hover:text-red-600 transition-colors disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" /> Remove
                      </button>
                    </div>
                  </fieldset>
                </li>
              );
            })}
          </ol>
        )}

        <button
          id={ADD_MEMBER_ID}
          type="button"
          onClick={addMember}
          disabled={!canAdd}
          className="cursor-pointer inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800 hover:underline disabled:opacity-50 disabled:cursor-not-allowed disabled:no-underline"
        >
          <Plus className="w-4 h-4" aria-hidden="true" /> Add a member
          {left > 0 && <span className="font-normal">({left} more)</span>}
        </button>
        {membersStatus && <p className="mt-1 text-xs text-slate-500">{membersStatus}</p>}
        <p className="mt-2 text-xs text-slate-500">
          You can list only some of them: the others are still counted in the number of people. Members
          don&apos;t need an account and get no email.
        </p>
        {formError && (
          <p role="alert" className="mt-2 text-xs text-red-600">
            {formError}
          </p>
        )}
      </fieldset>
    </div>
  );
}
