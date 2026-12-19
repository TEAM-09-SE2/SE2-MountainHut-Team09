import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ClipboardList,
  Clock,
  Copy,
  Footprints,
  Loader2,
  Plus,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import Navbar from "../components/common/Navbar";
import { useAuth } from "../context/AuthContext";
import { fetchOccupancy } from "../services/occupancyApi";
import { formatLongDate, formatTime, toHutDate } from "../utils/bookingFormat";
import { STATUS, STATUS_LABELS, seatsLabel, slotStatus } from "../utils/occupancy";

const TOOL_CARDS = [
  {
    to: "/staff/bookings",
    category: "Guests",
    title: "Bookings",
    description: "Review confirmed guest requests and dietary notes",
    icon: ClipboardList,
    iconBg: "bg-[#E5EFE3]",
    iconColor: "text-[#17493A]",
  },
  {
    to: "/staff/hikes",
    category: "Safety",
    title: "Active hikes",
    description: "Monitor hikers currently out on the trails",
    icon: Footprints,
    iconBg: "bg-[#E5EFE3]",
    iconColor: "text-[#17493A]",
  },
  {
    to: "/staff/slots",
    category: "Scheduling",
    title: "Time slots",
    description: "Set opening hours, tables, and capacity",
    icon: Clock,
    iconBg: "bg-[#E8ECDD]",
    iconColor: "text-[#17493A]",
  },
  {
    to: "/staff/slots?mode=copy",
    category: "Scheduling",
    title: "Copy week",
    description: "Reuse a previous weekly schedule",
    icon: Copy,
    iconBg: "bg-[#E8ECDD]",
    iconColor: "text-[#17493A]",
  },
  {
    to: "/staff/menus",
    category: "Kitchen",
    title: "Menus",
    description: "Update the menus linked to each service",
    icon: UtensilsCrossed,
    iconBg: "bg-[#F5EDDF]",
    iconColor: "text-[#75491F]",
  },
];

const EMPLOYEES_CARD = {
  to: "/staff/employees",
  category: "Team",
  title: "Employees",
  description: "Create and manage employee accounts",
  icon: Users,
  iconBg: "bg-[#E8ECDD]",
  iconColor: "text-[#17493A]",
};

const STATUS_BADGE_CLASSES = {
  [STATUS.AVAILABLE]: "bg-[#E2F0B0]/20 text-[#E2F0B0]",
  [STATUS.ALMOST_FULL]: "bg-amber-200/20 text-amber-100",
  [STATUS.FULL]: "bg-rose-200/20 text-rose-100",
};

const TICK_INTERVAL_MS = 60_000;

export default function StaffHome() {
  const { user } = useAuth();
  const [now, setNow] = useState(() => Date.now());
  const [occupancyState, setOccupancyState] = useState({
    status: "loading",
    slots: [],
  });

  const today = toHutDate(new Date(now).toISOString());
  const todayLabel = formatLongDate(`${today}T12:00:00Z`);
  const firstName = user?.firstName?.trim();
  const cards = user?.role === "warden" ? [...TOOL_CARDS, EMPLOYEES_CARD] : TOOL_CARDS;

  // Keep the highlighted service and hut date up to date while the page stays open
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setOccupancyState({ status: "loading", slots: [] });

    fetchOccupancy(today, today, { signal: controller.signal })
      .then((slots) => {
        setOccupancyState({ status: "ready", slots });
      })
      .catch((error) => {
        if (error?.name === "AbortError") return;
        setOccupancyState({ status: "error", slots: [] });
      });

    return () => controller.abort();
  }, [today]);

  const nextSlot =
    occupancyState.status === "ready"
      ? occupancyState.slots.find((slot) => Date.parse(slot.endAt) > now) ?? null
      : null;

  const isOngoing = nextSlot ? Date.parse(nextSlot.startAt) <= now : false;
  const nextSlotStatus = nextSlot ? slotStatus(nextSlot, now) : null;
  const availableSeats = nextSlot ? Math.max(nextSlot.freeSeats, 0) : 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F1] text-[#182C26]">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Hero section */}
        <section
          aria-labelledby="staff-home-heading"
          className="rounded-3xl bg-[#173B30] text-white p-6 sm:p-8 lg:p-10 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8"
        >
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-[#C9DBCE]">{todayLabel}</p>
            <h1
              id="staff-home-heading"
              className="mt-2 text-4xl sm:text-5xl font-bold tracking-tight text-white"
            >
              {firstName ? `Hello, ${firstName}` : "Hello"}
            </h1>
            <p className="mt-3 text-base sm:text-lg text-[#C9DBCE]">
              Reserve a table for a hiker or jump into today&apos;s hut operations.
            </p>
            <Link
              to="/staff/reserve"
              className="mt-7 inline-flex items-center justify-center gap-2 rounded-xl bg-[#E2F0B0] px-5 py-3 text-sm font-bold text-[#173B30] hover:bg-[#d7e89d] transition-colors whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-white/80 focus:ring-offset-2 focus:ring-offset-[#173B30]"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>Reserve for a hiker</span>
            </Link>
          </div>

          {/* Upcoming or current service summary card */}
          <Link
            to="/staff/occupancy"
            className="group w-full lg:w-[360px] shrink-0 rounded-2xl bg-[#2B5244] hover:bg-[#315d4d] border border-white/10 p-5 sm:p-6 transition-colors flex flex-col justify-between gap-4 focus:outline-none focus:ring-2 focus:ring-[#E2F0B0]"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C9DBCE]">
                <Calendar className="w-4 h-4 text-[#E2F0B0]" aria-hidden="true" />
                <span>{isOngoing ? "Current service" : "Next service"}</span>
              </span>
              {nextSlotStatus && STATUS_BADGE_CLASSES[nextSlotStatus] && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE_CLASSES[nextSlotStatus]}`}
                >
                  {STATUS_LABELS[nextSlotStatus]}
                </span>
              )}
            </div>

            <div className="min-h-[68px] flex flex-col justify-center">
              {occupancyState.status === "loading" && (
                <div className="flex items-center gap-2 text-sm text-[#C9DBCE]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#E2F0B0]" aria-hidden="true" />
                  <span>Loading today&apos;s schedule…</span>
                </div>
              )}

              {occupancyState.status === "error" && (
                <div className="flex items-start gap-2 text-sm text-[#C9DBCE]">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-200" aria-hidden="true" />
                  <span>Couldn&apos;t load today&apos;s occupancy. Open the occupancy view to retry.</span>
                </div>
              )}

              {occupancyState.status === "ready" && !nextSlot && (
                <>
                  <p className="text-xl font-bold text-white">
                    {occupancyState.slots.length > 0 ? "No more services today" : "No services today"}
                  </p>
                  <p className="mt-1 text-sm text-[#C9DBCE]">
                    {occupancyState.slots.length > 0
                      ? "All scheduled services for today have ended."
                      : "No time slots are scheduled for today."}
                  </p>
                </>
              )}

              {occupancyState.status === "ready" && nextSlot && (
                <>
                  <p className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                    {formatTime(nextSlot.startAt)} – {formatTime(nextSlot.endAt)}
                  </p>
                  <p className="mt-1 text-sm text-[#C9DBCE]">
                    {availableSeats === 0
                      ? `No free seats left (${nextSlot.totalSeats} total)`
                      : `${seatsLabel(availableSeats)} free of ${nextSlot.totalSeats}`}
                  </p>
                </>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10 text-sm font-bold text-[#E2F0B0]">
              <span>View occupancy</span>
              <ArrowRight
                className="w-4 h-4 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </div>
          </Link>
        </section>

        {/* Hut tools grid */}
        <section aria-labelledby="hut-tools-heading" className="mt-10 sm:mt-12">
          <h2 id="hut-tools-heading" className="text-2xl font-bold text-[#182C26]">
            Hut tools
          </h2>

          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {cards.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.to}
                  to={card.to}
                  className="group rounded-2xl bg-white border border-[#DCE4DA] hover:border-[#17493A]/50 p-5 sm:p-6 transition-all hover:shadow-sm flex items-start gap-4 focus:outline-none focus:ring-2 focus:ring-[#17493A]"
                >
                  <div
                    className={`w-12 h-12 rounded-xl shrink-0 flex items-center justify-center ${card.iconBg} ${card.iconColor}`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[#52655C]">{card.category}</p>
                        <h3 className="mt-0.5 text-xl font-bold text-[#182C26] group-hover:text-[#17493A] transition-colors">
                          {card.title}
                        </h3>
                      </div>
                      <ArrowUpRight
                        className="w-5 h-5 shrink-0 text-[#17493A] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-2 text-sm text-[#52655C]">{card.description}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}