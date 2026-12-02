import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarX2,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  Lock,
  RefreshCcw,
  Search,
  Users,
  Utensils,
  XCircle,
} from "lucide-react";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import BackToHomeLink from "../components/common/BackToHomeLink";
import MenuMarkdown from "../components/menu/MenuMarkdown";
import { useAuth } from "../context/AuthContext";
import { fetchSlotsByDate } from "../services/reservationApi";
import {
  HUT_TIME_ZONE,
  formatTime,
  formatTimeRange,
  todayAtHut,
} from "../utils/bookingFormat";

const FEW_SEATS_THRESHOLD = 5;
const DATE_PARAM_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const STATUS_THEMES = {
  available: {
    bar: "bg-emerald-600",
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
    Icon: CheckCircle2,
  },
  limited: {
    bar: "bg-amber-500",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    Icon: AlertTriangle,
  },
  full: {
    bar: "bg-slate-400",
    badge: "bg-slate-100 text-slate-700 border-slate-300",
    Icon: XCircle,
  },
  closed: {
    bar: "bg-slate-300",
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    Icon: Lock,
  },
};

function formatSelectedDate(dateStr) {
  return new Date(`${dateStr}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: HUT_TIME_ZONE,
  });
}

function seatsSummary(freeSeats, totalSeats) {
  const unit = totalSeats === 1 ? "seat" : "seats";
  return `${freeSeats} of ${totalSeats} ${unit} free`;
}

function closedReason(slot) {
  const now = Date.now();
  if (new Date(slot.endAt).getTime() <= now) {
    return "This meal slot has already ended.";
  }
  if (new Date(slot.startAt).getTime() <= now) {
    return "This meal slot has already started.";
  }
  return "Online bookings close 2 hours before the slot starts.";
}

function getSlotStatus(slot) {
  if (!slot.bookable) {
    return {
      themeKey: "closed",
      label: "Booking closed",
      detail: closedReason(slot),
      canBook: false,
    };
  }
  if (slot.freeSeats <= 0) {
    return {
      themeKey: "full",
      label: "Full",
      detail: "No seats remaining for this slot.",
      canBook: false,
    };
  }
  if (slot.freeSeats <= FEW_SEATS_THRESHOLD) {
    return {
      themeKey: "limited",
      label: "Few seats left",
      detail: seatsSummary(slot.freeSeats, slot.totalSeats),
      canBook: true,
    };
  }
  return {
    themeKey: "available",
    label: "Available",
    detail: seatsSummary(slot.freeSeats, slot.totalSeats),
    canBook: true,
  };
}

function resolveInitialDate(searchParams) {
  const param = searchParams.get("date");
  if (param && DATE_PARAM_REGEX.test(param)) {
    return param;
  }
  return todayAtHut();
}

function SlotBookingAction({ slot, date, canBook, user, returnPath }) {
  const navigate = useNavigate();

  if (!canBook) {
    return (
      <span className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-500">
        Not bookable
      </span>
    );
  }

  if (!user) {
    return (
      <button
        type="button"
        onClick={() => navigate("/login", { state: { from: returnPath } })}
        className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors shadow-xs"
      >
        Log in to book <ArrowRight className="w-4 h-4" />
      </button>
    );
  }

  if (user.role !== "hiker") {
    return (
      <span className="text-xs text-slate-500">
        Only hiker accounts can book tables.
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() =>
        navigate("/book-table", {
          state: { date, slotId: slot.id },
        })
      }
      className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors shadow-xs"
    >
      Book this slot <ArrowRight className="w-4 h-4" />
    </button>
  );
}

function MealSlotCard({ slot, date, user, returnPath }) {
  const status = getSlotStatus(slot);
  const theme = STATUS_THEMES[status.themeKey];
  const StatusIcon = theme.Icon;
  const startTime = formatTime(slot.startAt);
  const hasMenu = typeof slot.menu === "string" && slot.menu.trim().length > 0;
  const availabilityHref = `/availability?date=${encodeURIComponent(date)}&time=${encodeURIComponent(startTime)}`;

  return (
    <article
      className={`relative overflow-hidden rounded-2xl border border-slate-200/80 shadow-xs transition-colors ${
        status.canBook ? "bg-white" : "bg-slate-50/90"
      }`}
    >
      <div className={`absolute inset-y-0 left-0 w-1.5 ${theme.bar}`} />
      <div className="p-5 sm:p-6 pl-7 sm:pl-8">
        {/* Top row: meal time & availability badge */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Meal slot
            </p>
            <h2
              className={`flex items-center gap-2 text-2xl sm:text-3xl font-bold tracking-tight ${
                status.canBook ? "text-slate-900" : "text-slate-600"
              }`}
            >
              <Clock className="w-5 h-5 text-emerald-700 flex-shrink-0" />
              <span>{formatTimeRange(slot.startAt, slot.endAt)}</span>
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
              <Users className="w-4 h-4 text-slate-400 flex-shrink-0" />
              <span>{status.detail}</span>
            </p>
          </div>

          <span
            className={`self-start inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${theme.badge}`}
          >
            <StatusIcon className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
            <span>{status.label}</span>
          </span>
        </div>

        {/* Menu section: strictly isolated to this slot */}
        <div className="py-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
            <Utensils className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
            <span>Menu</span>
          </div>

          {hasMenu ? (
            <div className="rounded-xl bg-slate-50/80 border border-slate-100 p-4">
              <MenuMarkdown menu={slot.menu} />
            </div>
          ) : (
            <p className="rounded-xl bg-slate-50 border border-dashed border-slate-200 px-4 py-3 text-sm italic text-slate-500">
              Menu not yet available
            </p>
          )}
        </div>

        {/* Actions: check availability (read-only) & booking flow */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <Link
            to={availabilityHref}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Search className="w-4 h-4 text-emerald-700" />
            <span>Check availability</span>
          </Link>

          <SlotBookingAction
            slot={slot}
            date={date}
            canBook={status.canBook}
            user={user}
            returnPath={returnPath}
          />
        </div>
      </div>
    </article>
  );
}

export default function MealDetails() {
  const { user } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const dateInputId = useId();
  const dateInputRef = useRef(null);

  const [date, setDate] = useState(() => resolveInitialDate(searchParams));
  const [status, setStatus] = useState("loading"); // "loading" | "success" | "error"
  const [slots, setSlots] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");

  const latestRequestId = useRef(0);

  const loadSlots = useCallback(async (targetDate) => {
    const requestId = ++latestRequestId.current;
    setStatus("loading");
    setErrorMessage("");
    try {
      const data = await fetchSlotsByDate(targetDate);
      if (requestId !== latestRequestId.current) {
        return;
      }
      const sorted = [...(Array.isArray(data) ? data : [])].sort(
        (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
      );
      setSlots(sorted);
      setStatus("success");
    } catch (err) {
      if (requestId !== latestRequestId.current) {
        return;
      }
      setErrorMessage(
        err?.status
          ? err.message
          : "Unable to connect to Skyreach Hut. Please check your connection and try again.",
      );
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void loadSlots(date);
  }, [date, loadSlots]);

  const handleDateChange = (nextDate) => {
    if (!nextDate) {
      return;
    }
    setDate(nextDate);
    setSearchParams({ date: nextDate }, { replace: true });
  };

  const focusDatePicker = () => {
    dateInputRef.current?.focus();
    dateInputRef.current?.showPicker?.();
  };

  const returnPath = `${location.pathname}?date=${encodeURIComponent(date)}`;

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900 overflow-x-hidden flex flex-col justify-between">
      <Navbar />

      <main className="flex-1 bg-slate-50">
        <section className="py-10 lg:py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <BackToHomeLink className="mb-6" />

            {/* Header */}
            <div className="mb-8">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Skyreach Hut · 2,500m
              </p>
              <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight mb-3">
                Meal times &amp; menus
              </h1>
              <p className="text-base sm:text-lg text-slate-600 max-w-2xl">
                Browse daily meal slots, seat availability, and alpine menus before checking availability for your party.
              </p>
            </div>

            {/* Mobile-first layout: Date & Slots first, Info panel second */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Primary column: Date selector + Slots list */}
              <div className="lg:col-span-8 space-y-6">
                {/* Date selection bar */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="sm:w-64">
                      <label
                        htmlFor={dateInputId}
                        className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                      >
                        <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Select date</span>
                      </label>
                      <input
                        ref={dateInputRef}
                        id={dateInputId}
                        type="date"
                        value={date}
                        onChange={(e) => handleDateChange(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3">
                      <p className="text-sm sm:text-base font-semibold text-emerald-800">
                        {formatSelectedDate(date)}
                      </p>
                      {date !== todayAtHut() && (
                        <button
                          type="button"
                          onClick={() => handleDateChange(todayAtHut())}
                          className="cursor-pointer text-xs font-semibold text-emerald-700 hover:underline px-2.5 py-1.5 rounded-lg bg-emerald-50"
                        >
                          Today
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* State: Loading */}
                {status === "loading" && (
                  <div
                    role="status"
                    className="flex flex-col items-center justify-center h-52 bg-white rounded-2xl border border-slate-200 border-dashed p-6 text-center"
                  >
                    <Loader2 className="w-8 h-8 text-emerald-700 animate-spin mb-3" />
                    <p className="text-slate-700 font-medium">
                      Loading meal slots and menus...
                    </p>
                  </div>
                )}

                {/* State: Network / API error (never replaced by empty list) */}
                {status === "error" && (
                  <div
                    role="alert"
                    className="flex flex-col items-center justify-center bg-red-50 rounded-2xl border border-red-200 p-8 text-center"
                  >
                    <AlertCircle className="w-10 h-10 text-red-600 mb-3" />
                    <h2 className="text-lg font-bold text-slate-900 mb-1">
                      Could not load meal details
                    </h2>
                    <p className="text-sm text-slate-700 max-w-md mb-4">
                      {errorMessage}
                    </p>
                    <button
                      type="button"
                      onClick={() => loadSlots(date)}
                      className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-white border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors shadow-xs"
                    >
                      <RefreshCcw className="w-4 h-4" />
                      <span>Retry</span>
                    </button>
                  </div>
                )}

                {/* State: Empty (no slots scheduled on chosen date) */}
                {status === "success" && slots.length === 0 && (
                  <div className="flex flex-col items-center justify-center bg-white rounded-2xl border border-slate-200 border-dashed p-8 text-center">
                    <CalendarX2 className="w-10 h-10 text-slate-400 mb-3" />
                    <h2 className="text-lg font-bold text-slate-900 mb-1">
                      No meal slots scheduled for this date
                    </h2>
                    <p className="text-sm text-slate-600 max-w-md mb-4">
                      There are no lunch or dinner shifts published for{" "}
                      <span className="font-medium text-slate-800">
                        {formatSelectedDate(date)}
                      </span>
                      . Choose another day to view available meals.
                    </p>
                    <button
                      type="button"
                      onClick={focusDatePicker}
                      className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 transition-colors"
                    >
                      <Calendar className="w-4 h-4" />
                      <span>Change date</span>
                    </button>
                  </div>
                )}

                {/* State: Success with slots */}
                {status === "success" && slots.length > 0 && (
                  <div className="space-y-4">
                    {slots.map((slot) => (
                      <MealSlotCard
                        key={slot.id}
                        slot={slot}
                        date={date}
                        user={user}
                        returnPath={returnPath}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Info panel: rendered after date & slots on mobile */}
              <aside className="lg:col-span-4 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-lg mb-2">
                    <Info className="w-5 h-5 text-emerald-700 flex-shrink-0" />
                    <h2>How meal booking works</h2>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    All times are shown in Skyreach Hut local time (Europe/Rome). Menus are prepared per meal slot and updated by hut staff.
                  </p>

                  <ul className="mt-5 pt-5 border-t border-slate-100 space-y-3 text-sm text-slate-700">
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                      <span>
                        <strong>Available:</strong> open for booking with seats free
                      </span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                      <span>
                        <strong>Few seats left:</strong> 5 or fewer seats remaining
                      </span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <XCircle className="w-4 h-4 text-slate-500 flex-shrink-0" />
                      <span>
                        <strong>Full:</strong> all seats in this slot are reserved
                      </span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Lock className="w-4 h-4 text-slate-500 flex-shrink-0" />
                      <span>
                        <strong>Booking closed:</strong> less than 2 hours before start
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
                  <h3 className="text-base font-bold text-slate-900 mb-1.5">
                    Ready to check your group size?
                  </h3>
                  <p className="text-sm text-slate-600 mb-3">
                    Checking availability lets you test table allocation for your exact party size without reserving seats.
                  </p>
                  <Link
                    to={`/availability?date=${encodeURIComponent(date)}`}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline"
                  >
                    <span>Go to availability check</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </aside>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}