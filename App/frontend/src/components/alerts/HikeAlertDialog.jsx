import React, { useId, useRef } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, Phone } from "lucide-react";
import ModalDialog from "../common/ModalDialog";
import { formatTime, peopleLabel } from "../../utils/bookingFormat";
import { formatHikeDateTime } from "../../utils/hikeFormat";
import {
  ACTIVE_HIKES_PATH,
  formatAlertTime,
  formatShortDate,
  hikerName,
  isLastAlert,
  lateHeading,
} from "../../utils/hikeAlertFormat";

const LABEL = "text-[11px] font-semibold tracking-wide text-slate-500 uppercase mb-1";

/**
 * MH-24: the pop-up of one alert, over any page. A missing alert is red and links to the active
 * hikes (MH-21); a return alert is green and says that no follow-up action is required.
 * The focus starts on the title; Escape acknowledges, a click outside does nothing.
 */
export default function HikeAlertDialog({ alert, position, total, onAcknowledge }) {
  return alert.kind === "returned" ? (
    <ReturnedAlert alert={alert} position={position} total={total} onAcknowledge={onAcknowledge} />
  ) : (
    <MissingAlert alert={alert} position={position} total={total} onAcknowledge={onAcknowledge} />
  );
}

function AlertFrame({ tone, label, title, summary, position, total, onAcknowledge, children }) {
  const titleId = useId();
  const summaryId = useId();
  const titleRef = useRef(null);
  const missing = tone === "missing";

  return (
    <ModalDialog
      role="alertdialog"
      labelledBy={titleId}
      describedBy={summaryId}
      initialFocusRef={titleRef}
      closeOnOutsideClick={false}
      onClose={onAcknowledge}
      className="max-w-2xl overflow-hidden"
    >
      <div className={`h-2 ${missing ? "bg-red-700" : "bg-emerald-700"}`} aria-hidden="true" />
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <p
            className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide ${
              missing ? "text-red-700" : "text-emerald-800"
            }`}
          >
            {missing ? (
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            )}
            {label}
          </p>
          {total > 1 && (
            <p className="shrink-0 text-xs font-medium text-slate-500">
              {position} of {total}
            </p>
          )}
        </div>

        <h2
          ref={titleRef}
          id={titleId}
          tabIndex={-1}
          className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 outline-none break-words"
        >
          {title}
        </h2>

        <div
          id={summaryId}
          className={`mt-4 rounded-xl border p-4 text-sm ${
            missing
              ? "border-red-200 bg-red-50 text-red-900"
              : "border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          {summary}
        </div>

        {children}
      </div>
    </ModalDialog>
  );
}

function MissingAlert({ alert, position, total, onAcknowledge }) {
  const { hike } = alert;
  const name = hikerName(hike);
  const points = hike.passagePoints ?? [];
  const last = isLastAlert(alert);

  return (
    <AlertFrame
      tone="missing"
      label={`Missing hiker · Alert at ${formatAlertTime(alert.createdAt)}`}
      title={`${name} has not come back`}
      position={position}
      total={total}
      onAcknowledge={onAcknowledge}
      summary={
        <>
          <p className="font-bold">{lateHeading(alert.hoursLate)}</p>
          <p className="mt-1">
            Expected back at {formatTime(hike.expectedReturnAt)} on{" "}
            {formatShortDate(hike.expectedReturnAt)}, and the hike has not been marked as
            completed. Assess the situation and follow the hut&apos;s safety procedure.
          </p>
        </>
      }
    >
      <div className="mt-6 grid gap-6 sm:grid-cols-2 text-sm">
        <dl className="grid gap-4 content-start">
          <div>
            <dt className={LABEL}>Hiker</dt>
            <dd className="font-semibold text-slate-900 break-words">{name}</dd>
            <dd className="mt-1">
              {hike.hiker.phone ? (
                <a
                  href={`tel:${hike.hiker.phone}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 hover:underline"
                >
                  <Phone className="w-4 h-4" aria-hidden="true" />
                  <span className="sr-only">Phone: </span>
                  {hike.hiker.phone}
                </a>
              ) : (
                <span className="text-slate-500">No phone number given</span>
              )}
            </dd>
          </div>
          <div>
            <dt className={LABEL}>Party</dt>
            <dd className="text-slate-800">
              {hike.partySize ? peopleLabel(hike.partySize) : "Not given by the hiker"}
            </dd>
          </div>
        </dl>

        <dl className="grid gap-4 content-start">
          <div>
            <dt className={LABEL}>Hike</dt>
            <dd className="font-semibold text-slate-900 break-words">{hike.destination}</dd>
            <dd className="mt-0.5 text-slate-700 whitespace-pre-line break-words">{hike.route}</dd>
          </div>
          <div>
            <dt className={LABEL}>Passage points</dt>
            <dd>
              {points.length === 0 ? (
                <span className="text-slate-500">No passage points</span>
              ) : (
                <ol className="space-y-1">
                  {points.map((point, index) => (
                    <li key={`${index}-${point}`} className="flex items-start gap-2 text-slate-800">
                      <span className="inline-flex items-center justify-center w-5 h-5 shrink-0 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                        {index + 1}
                      </span>
                      <span className="break-words">{point}</span>
                    </li>
                  ))}
                </ol>
              )}
            </dd>
          </div>
          <div>
            <dt className={LABEL}>Departure</dt>
            <dd className="text-slate-800">{formatHikeDateTime(hike.departureAt)}</dd>
          </div>
          <div>
            <dt className={LABEL}>Expected return</dt>
            <dd className="font-semibold text-red-800">
              {formatHikeDateTime(hike.expectedReturnAt)}
            </dd>
          </div>
        </dl>
      </div>

      <p className="mt-6 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
        The wardens also get this alert by email.{" "}
        {last
          ? "This is the last alert: the hike stays missing on the active hikes page until the hiker marks it as completed."
          : "A new alert comes every hour, up to 6 hours after the expected return, until the hiker marks the hike as completed."}
      </p>

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <button
          type="button"
          onClick={onAcknowledge}
          className="cursor-pointer rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
        >
          Acknowledge
        </button>
        <Link
          to={ACTIVE_HIKES_PATH}
          onClick={onAcknowledge}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 transition-colors"
        >
          Open active hikes
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>
    </AlertFrame>
  );
}

function ReturnedAlert({ alert, position, total, onAcknowledge }) {
  const { hike } = alert;
  const name = hikerName(hike);

  return (
    <AlertFrame
      tone="returned"
      label={`Hiker back · Alert at ${formatAlertTime(alert.createdAt)}`}
      title={`${name} is back`}
      position={position}
      total={total}
      onAcknowledge={onAcknowledge}
      summary={
        <>
          <p className="font-bold">No follow-up action is required.</p>
          <p className="mt-1">
            {name} was missing and has marked the hike as completed at{" "}
            {formatTime(hike.completedAt)} on {formatShortDate(hike.completedAt)}. The hike is no
            longer on the active hikes page.
          </p>
        </>
      }
    >
      <dl className="mt-6 grid gap-4 sm:grid-cols-2 text-sm">
        <div className="sm:col-span-2">
          <dt className={LABEL}>Hike</dt>
          <dd className="font-semibold text-slate-900 break-words">{hike.destination}</dd>
          <dd className="mt-0.5 text-slate-700 whitespace-pre-line break-words">{hike.route}</dd>
        </div>
        <div>
          <dt className={LABEL}>Expected return</dt>
          <dd className="text-slate-800">{formatHikeDateTime(hike.expectedReturnAt)}</dd>
        </div>
        <div>
          <dt className={LABEL}>Completed</dt>
          <dd className="font-semibold text-emerald-800">{formatHikeDateTime(hike.completedAt)}</dd>
        </div>
      </dl>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={onAcknowledge}
          className="cursor-pointer w-full sm:w-auto rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 transition-colors"
        >
          OK
        </button>
      </div>
    </AlertFrame>
  );
}
