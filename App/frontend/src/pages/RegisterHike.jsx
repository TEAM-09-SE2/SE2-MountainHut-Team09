import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, Info, Loader2, Mountain, Users } from "lucide-react";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import InputField from "../components/common/InputField";
import HikeDetails from "../components/hike/HikeDetails";
import PassagePointsEditor from "../components/hike/PassagePointsEditor";
import PredefinedHikesPanel from "../components/hike/PredefinedHikesPanel";
import ConfirmDialog from "../components/hike/ConfirmDialog";
import PartyEditor from "../components/hike/PartyEditor";
import HikeParty from "../components/hike/HikeParty";
import PartySummaryPanel from "../components/hike/PartySummaryPanel";
import { useAuth } from "../context/AuthContext";
import usePartyForm, { PARTY_SIZE_ID } from "../hooks/usePartyForm";
import { fetchPredefinedHikes, registerHike } from "../services/hikeApi";
import {
  EMPTY_HIKE_FORM,
  MAX_DESTINATION_LENGTH,
  MAX_ROUTE_LENGTH,
  applyPredefinedHike,
  charCount,
  isHikeFormDirty,
  toHikePayload,
  validateHikeForm,
} from "../utils/hikeFormat";
import { describeLoadError, describeRegisterError } from "../utils/hikeErrors";
import { isPartyDirty, toRegisterPartyPayload } from "../utils/partyFormat";

//Fields in the order of the page: after a failed check the focus goes to the first wrong one
const FIELD_ORDER = ["destination", "route", "passagePoints", "departureAt", "expectedReturnAt"];
const FIELD_IDS = {
  destination: "hike-destination",
  route: "hike-route",
  departureAt: "hike-departure",
  expectedReturnAt: "hike-return",
};

function TextArea({ id, label, value, onChange, onBlur, error, disabled, helperText, placeholder }) {
  return (
    <div className="mb-4 text-left">
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
      >
        {label}
      </label>
      <textarea
        id={id}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        disabled={disabled}
        rows={3}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`w-full px-3 py-2.5 bg-white border ${
          error
            ? "border-red-400 focus:ring-red-400"
            : "border-slate-200 focus:border-emerald-600 focus:ring-emerald-600"
        } rounded-xl text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-opacity-20 transition-all disabled:bg-slate-50`}
      />
      {helperText && <p className="mt-1 text-xs text-slate-500">{helperText}</p>}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}


//Registering helps the staff but is not a safety service: said next to "Register" and on the confirmation
function SafetyNote({ className = "" }) {
  return (
    <p className={`flex items-start gap-2 text-xs text-slate-500 ${className}`}>
      <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
      Registering your hike helps the hut staff understand your itinerary. It does not guarantee your
      safety and does not replace official rescue procedures.
    </p>
  );
}

//The name of the logged-in hiker, first in the party
const fullName = (user) => `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim();

//The confirmation shows the hike as the API saved it
function HikeRegistered({ hike, hikerName, onRegisterAnother }) {
  const titleRef = useRef(null);
  useEffect(() => titleRef.current?.focus(), []);

  return (
    <div className="max-w-3xl">
      <section
        aria-labelledby="hike-registered-title"
        className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs"
      >
        <div className="flex items-start gap-3 mb-5">
          <CheckCircle2 className="w-8 h-8 text-emerald-700 shrink-0" aria-hidden="true" />
          <div>
            <h1
              id="hike-registered-title"
              ref={titleRef}
              tabIndex={-1}
              className="text-2xl font-extrabold tracking-tight outline-none"
            >
              Hike registered
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {hike.partySize == null
                ? "Your itinerary has been saved."
                : "Your itinerary and your party have been saved."}
            </p>
          </div>
        </div>

        <div data-testid="registered-hike" className="rounded-xl border border-slate-100 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-lg font-bold text-slate-900 break-words">{hike.destination}</h2>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
              Registered
            </span>
          </div>
          <HikeDetails hike={hike} />
          <div className="mt-4 pt-4 border-t border-slate-200">
            <HikeParty hike={hike} hikerName={hikerName} />
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          You can change the party from My hikes until the departure.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/my-hikes"
            className="inline-flex rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 transition-colors"
          >
            See my hikes
          </Link>
          <button
            type="button"
            onClick={onRegisterAnother}
            className="cursor-pointer inline-flex rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-800 hover:border-emerald-600 hover:text-emerald-800 transition-colors"
          >
            Register another hike
          </button>
        </div>
        <SafetyNote className="mt-5" />
      </section>
    </div>
  );
}

//A logged-in hiker registers a planned hike, optionally starting from a proposed one
export default function RegisterHike() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();

  const [values, setValues] = useState(EMPTY_HIKE_FORM);
  //Errors are shown for a field once the hiker left it, and for all of them after "Register"
  const [touched, setTouched] = useState({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  //One flag per passage point: a point added later starts without an error, even after "Register"
  const [touchedPoints, setTouchedPoints] = useState([]);
  //Errors returned by the API, cleared as soon as the field changes
  const [serverErrors, setServerErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(null);

  const [predefined, setPredefined] = useState({ status: "loading", hikes: [], error: "" });
  //A proposed hike waiting for "replace what I typed?", or "discard"
  const [pending, setPending] = useState(null);
  const [focusField, setFocusField] = useState(null);
  //Blocks a second submit while the first one is still running (double click, Enter twice)
  const submittingRef = useRef(false);
  //MH-23: the optional party, with its own errors
  const partyForm = usePartyForm();

  const handleAuthError = useCallback(
    (kind) => {
      if (kind === "login") {
        //Session expired: the route guard sends the hiker to the login page, nothing was saved
        setUser(null);
      } else {
        setUser((current) => (current ? { ...current, mustChangePassword: true } : current));
      }
    },
    [setUser],
  );

  const loadPredefined = useCallback(async () => {
    setPredefined({ status: "loading", hikes: [], error: "" });
    try {
      const hikes = await fetchPredefinedHikes();
      setPredefined({ status: "ready", hikes: Array.isArray(hikes) ? hikes : [], error: "" });
    } catch (err) {
      if (err.status === 401) return handleAuthError("login");
      if (err.code === "PASSWORD_CHANGE_REQUIRED") return handleAuthError("password");
      setPredefined({ status: "error", hikes: [], error: describeLoadError(err) });
    }
  }, [handleAuthError]);

  useEffect(() => {
    void loadPredefined();
  }, [loadPredefined]);

  useEffect(() => {
    if (!focusField) return;
    let id = FIELD_IDS[focusField] ?? focusField;
    if (focusField === "passagePoints") {
      id = document.querySelector('[aria-invalid="true"][data-point-index]')?.id ?? "add-passage-point";
    } else if (focusField === "party") {
      id = PARTY_SIZE_ID;
    }
    document.getElementById(id)?.focus();
    setFocusField(null);
  }, [focusField]);

  const clientErrors = validateHikeForm(values);
  const shown = (field) => submitAttempted || touched[field];
  const errorFor = (field) => serverErrors[field] || (shown(field) ? clientErrors[field] : undefined);
  const pointErrors = (clientErrors.passagePoints ?? []).map((error, index) =>
    touchedPoints[index] ? error : null,
  );

  const change = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => {
      const next = { ...current };
      delete next[field];
      if (field === "passagePoints") delete next.passagePointsList;
      //The return is checked against the departure, so a new departure can fix it
      if (field === "departureAt") delete next.expectedReturnAt;
      return next;
    });
    setFormError("");
  };
  const touch = (field) => () => setTouched((current) => ({ ...current, [field]: true }));

  const changePoints = (points, removedIndex) => {
    change("passagePoints", points);
    setTouchedPoints((current) =>
      removedIndex === undefined
        ? points.map((_, index) => current[index] ?? false)
        : current.filter((_, index) => index !== removedIndex),
    );
  };
  const touchPoint = (index) =>
    setTouchedPoints((current) => current.map((flag, i) => (i === index ? true : flag)));

  const fillFromPredefined = (hike) => {
    setValues((current) => applyPredefinedHike(current, hike));
    setTouchedPoints([]);
    setServerErrors({});
    setFormError("");
    setPending(null);
  };

  const changeParty = (party) => {
    partyForm.setParty(party);
    setServerErrors((current) => {
      const next = { ...current };
      delete next.party;
      return next;
    });
    setFormError("");
  };

  //The party is kept when a proposed hike replaces the itinerary, so it doesn't count here
  const askToUsePredefined = (hike) => {
    if (isHikeFormDirty(values)) {
      setPending({ kind: "replace", hike });
    } else {
      fillFromPredefined(hike);
    }
  };

  const leave = () => {
    void navigate("/my-hikes");
  };
  const handleCancel = () => {
    if (isHikeFormDirty(values) || isPartyDirty(partyForm.party)) setPending({ kind: "discard" });
    else leave();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) return;

    setSubmitAttempted(true);
    setTouchedPoints(values.passagePoints.map(() => true));
    setFormError("");
    setServerErrors({});
    const errors = validateHikeForm(values);
    const firstWrong = FIELD_ORDER.find((field) => errors[field]);
    //The party comes after the itinerary on the page
    const firstWrongParty = partyForm.revealAll();
    if (firstWrong || errors.passagePointsList || firstWrongParty) {
      setFocusField(firstWrong ?? (errors.passagePointsList ? "passagePoints" : firstWrongParty));
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const hike = await registerHike({ ...toHikePayload(values), ...toRegisterPartyPayload(partyForm.party) });
      setSaved(hike);
    } catch (err) {
      const outcome = describeRegisterError(err);
      if (outcome.auth) {
        handleAuthError(outcome.auth);
      } else if (outcome.field) {
        setServerErrors({ [outcome.field]: outcome.message });
        setFocusField(outcome.field === "passagePointsList" ? "passagePoints" : outcome.field);
      } else {
        setFormError(outcome.message);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const registerAnother = () => {
    setValues(EMPTY_HIKE_FORM);
    partyForm.reset();
    setTouched({});
    setTouchedPoints([]);
    setSubmitAttempted(false);
    setServerErrors({});
    setFormError("");
    setPending(null);
    setSaved(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-8">
        <nav aria-label="Breadcrumb" className="text-xs font-semibold tracking-wide uppercase text-slate-500 mb-3">
          <Link to="/my-hikes" className="hover:text-emerald-700">
            My hikes
          </Link>{" "}
          / {saved ? "Confirmation" : "New"}
        </nav>

        {saved ? (
          <HikeRegistered hike={saved} hikerName={fullName(user)} onRegisterAnother={registerAnother} />
        ) : (
          <>
            <div className="mb-6">
              <h1 className="text-3xl font-extrabold tracking-tight">Register a hike</h1>
              <p className="text-sm text-slate-600 mt-1">
                Share your planned route, and who is going with you, with the hut before you leave.
              </p>
            </div>

            <div className="grid lg:grid-cols-3 gap-6">
              <form
                noValidate
                onSubmit={handleSubmit}
                aria-labelledby="hike-form-title"
                aria-busy={submitting}
                className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs"
              >
                <h2 id="hike-form-title" className="text-base font-bold mb-4 flex items-center gap-2">
                  <Mountain className="w-5 h-5 text-emerald-700" aria-hidden="true" /> Your itinerary
                </h2>

                {pending?.kind === "replace" && (
                  <ConfirmDialog
                    title={`Replace what you entered with the hike to ${pending.hike.destination}?`}
                    description="The destination, route and passage points will be replaced. The departure and return times and your party are kept."
                    confirmLabel="Replace"
                    cancelLabel="Keep my details"
                    onConfirm={() => fillFromPredefined(pending.hike)}
                    onCancel={() => setPending(null)}
                  />
                )}
                {pending?.kind === "discard" && (
                  <ConfirmDialog
                    title="Discard this hike?"
                    description="What you entered will not be saved."
                    confirmLabel="Discard"
                    cancelLabel="Keep editing"
                    onConfirm={leave}
                    onCancel={() => setPending(null)}
                  />
                )}

                <InputField
                  id={FIELD_IDS.destination}
                  label="Destination *"
                  value={values.destination}
                  onChange={(e) => change("destination", e.target.value)}
                  onBlur={touch("destination")}
                  error={errorFor("destination")}
                  disabled={submitting}
                  placeholder="e.g. Monviso summit"
                  aria-invalid={Boolean(errorFor("destination"))}
                  helperText={`${charCount(values.destination)}/${MAX_DESTINATION_LENGTH} characters`}
                />

                <TextArea
                  id={FIELD_IDS.route}
                  label="Route description *"
                  value={values.route}
                  onChange={(e) => change("route", e.target.value)}
                  onBlur={touch("route")}
                  error={errorFor("route")}
                  disabled={submitting}
                  placeholder="e.g. via the Chiaretto lake"
                  helperText={`${charCount(values.route)}/${MAX_ROUTE_LENGTH} characters`}
                />

                <PassagePointsEditor
                  points={values.passagePoints}
                  errors={pointErrors}
                  listError={serverErrors.passagePointsList || (submitAttempted ? clientErrors.passagePointsList : "")}
                  onChange={changePoints}
                  onBlur={touchPoint}
                  disabled={submitting}
                />

                <div className="grid sm:grid-cols-2 gap-x-4">
                  <InputField
                    id={FIELD_IDS.departureAt}
                    label="Planned departure *"
                    type="datetime-local"
                    value={values.departureAt}
                    onChange={(e) => change("departureAt", e.target.value)}
                    onBlur={touch("departureAt")}
                    error={errorFor("departureAt")}
                    disabled={submitting}
                    aria-invalid={Boolean(errorFor("departureAt"))}
                    helperText="Hut time (Europe/Rome)"
                  />
                  <InputField
                    id={FIELD_IDS.expectedReturnAt}
                    label="Expected return *"
                    type="datetime-local"
                    value={values.expectedReturnAt}
                    onChange={(e) => change("expectedReturnAt", e.target.value)}
                    onBlur={touch("expectedReturnAt")}
                    error={errorFor("expectedReturnAt")}
                    disabled={submitting}
                    aria-invalid={Boolean(errorFor("expectedReturnAt"))}
                    helperText="Hut time (Europe/Rome)"
                  />
                </div>

                <section aria-labelledby="party-title" className="mt-2 pt-5 border-t border-slate-100 mb-4">
                  <h2 id="party-title" className="text-base font-bold mb-1 flex items-center gap-2">
                    <Users className="w-5 h-5 text-emerald-700" aria-hidden="true" /> Your party
                    <span className="text-sm font-normal text-slate-500">· optional</span>
                  </h2>
                  <p className="text-sm text-slate-600 mb-4">
                    Helps the staff know how many people are out and who they are.
                  </p>
                  <PartyEditor
                    party={partyForm.party}
                    onChange={changeParty}
                    errors={partyForm.visibleErrors}
                    onBlur={partyForm.touch}
                    disabled={submitting}
                    formError={serverErrors.party}
                  />
                </section>

                <p className="text-xs text-slate-500 mb-4">* Required fields</p>

                {formError && (
                  <div
                    role="alert"
                    className="mb-4 p-3 bg-red-50 border border-red-100 rounded-xl flex items-start gap-2 text-sm text-red-700"
                  >
                    <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" /> {formError}
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-3">
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={submitting}
                    className="cursor-pointer rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 transition-colors disabled:opacity-60 disabled:cursor-wait"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    {submitting ? "Registering…" : "Register hike"}
                  </button>
                </div>
                <SafetyNote className="mt-4 sm:justify-end sm:text-right" />
              </form>

              <div className="space-y-6">
                <PartySummaryPanel party={partyForm.party} hikerName={fullName(user)} />
                <PredefinedHikesPanel
                  status={predefined.status}
                  hikes={predefined.hikes}
                  error={predefined.error}
                  onRetry={loadPredefined}
                  onUse={askToUsePredefined}
                  disabled={submitting}
                />
              </div>
            </div>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
