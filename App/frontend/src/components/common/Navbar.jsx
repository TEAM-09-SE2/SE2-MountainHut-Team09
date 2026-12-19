import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Mountain, LogOut, User, Menu, X, KeyRound } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import Toast from "../Toast";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isStaff = user?.role === "employee" || user?.role === "warden";
  const isWarden = user?.role === "warden";

  const [logoutNotice, setLogoutNotice] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const hideNoticeTimeoutRef = useRef(null);

  // A plain <a href="/"> reloads the page and the browser keeps the scroll position, so on the
  // home page it looked like nothing happened: go to the top instead
  const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  // Close the phone menu whenever the page (or the #section) changes
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    return () => {
      if (hideNoticeTimeoutRef.current) {
        clearTimeout(hideNoticeTimeoutRef.current);
      }
    };
  }, []);

  const closeLogoutNotice = () => {
    if (hideNoticeTimeoutRef.current) {
      clearTimeout(hideNoticeTimeoutRef.current);
      hideNoticeTimeoutRef.current = null;
    }
    setLogoutNotice("");
  };

  const handleLogout = async () => {
    await logout();
    setLogoutNotice("You have been signed out successfully.");

    if (hideNoticeTimeoutRef.current) {
      clearTimeout(hideNoticeTimeoutRef.current);
    }

    hideNoticeTimeoutRef.current = setTimeout(() => {
      setLogoutNotice("");
      hideNoticeTimeoutRef.current = null;
    }, 3500);
  };

  return (
    <>
      {/* Outside the header: its backdrop-blur would make a fixed child sit inside the header */}
      <Toast visible={Boolean(logoutNotice)} message={logoutNotice} onClose={closeLogoutNotice} />
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-100 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-16 grid grid-cols-4 lg:grid-cols-12 items-center gap-4">
            <Link
              to="/"
              onClick={scrollToTop}
              className="col-span-2 lg:col-span-3 flex items-center gap-2.5"
            >
              <div className="p-1.5 bg-emerald-100 rounded-lg text-emerald-700">
                <Mountain className="w-6 h-6" />
              </div>
              <span className="font-bold text-lg tracking-tight text-slate-900">
                Skyreach Hut
              </span>
            </Link>

            {/* Staff have up to eight links, which fit on one line only from 1280px: below, they use the menu */}
            <nav
              className={`hidden col-span-6 justify-center whitespace-nowrap ${
                isStaff ? "xl:flex gap-x-4" : "lg:flex gap-x-8"
              }`}
            >
              <a href="/" className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors">
                Home
              </a>
              {/* These sections exist only on the hiker home page */}
              {!isStaff && (
                <>
                  <a
                    href="/#how-it-works"
                    className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors"
                  >
                    How it works
                  </a>
                  <Link
                    to="/meals"
                    className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors"
                  >
                    Meals &amp; menus
                  </Link>
                  <Link
                    to="/availability"
                    className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors"
                  >
                    Availability
                  </Link>
                  {user?.role === "hiker" && (
                    <Link
                      to="/my-bookings"
                      className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors"
                    >
                      My bookings
                    </Link>
                  )}
                  {user?.role === "hiker" && (
                    <Link
                      to="/my-hikes"
                      className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors"
                    >
                      My hikes
                    </Link>
                  )}
                </>
              )}
              {isStaff && (
                <>
                  <Link
                    to="/staff/reserve"
                    title="Reserve for a hiker"
                    className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors"
                  >
                    Reserve
                  </Link>
                  <Link
                    to="/staff/bookings"
                    className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors"
                  >
                    Bookings
                  </Link>
                  <Link
                    to="/staff/hikes"
                    className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors"
                  >
                    Active hikes
                  </Link>
                  <Link
                    to="/staff/slots"
                    className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors"
                  >
                    Time slots
                  </Link>
                  <Link
                    to="/staff/menus"
                    className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors"
                  >
                    Menus
                  </Link>
                  <Link
                    to="/staff/occupancy"
                    className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors"
                  >
                    Occupancy
                  </Link>
                  {isWarden && (
                    <Link
                      to="/staff/employees"
                      className="text-sm font-medium text-slate-600 hover:text-emerald-700 transition-colors"
                    >
                      Employees
                    </Link>
                  )}
                </>
              )}
            </nav>

            {/* Always in the last three columns, also when the links in the middle are hidden */}
            <div className="col-span-2 lg:col-span-3 lg:col-start-10 flex justify-end items-center gap-3">
              {user ? (
                <div className="flex items-center gap-3">
                  <span className="hidden sm:flex items-center gap-2 bg-slate-100 px-3 py-1 rounded-full">
                    <User className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
                    <span className="flex flex-col leading-tight">
                      <span className="text-xs font-semibold text-slate-700">{user.firstName}</span>
                      <span className="text-[10px] font-medium text-slate-500 capitalize">{user.role}</span>
                    </span>
                  </span>
                  <Link
                    to="/change-password"
                    className="p-2 text-slate-500 hover:text-emerald-700 transition-colors"
                    title="Change password"
                    aria-label="Change password"
                  >
                    <KeyRound className="w-5 h-5" />
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="cursor-pointer p-2 text-slate-500 hover:text-red-600 transition-colors"
                    title="Sign out"
                  >
                    <LogOut className="w-5 h-5" />
                  </button>
                </div>
              ) : (
                <>
                  <button
                    onClick={() => navigate("/login")}
                    className="cursor-pointer text-sm font-medium text-slate-700 hover:text-slate-900 px-3 py-2 hidden sm:block transition-colors"
                  >
                    Sign in
                  </button>
                  <button
                    onClick={() => navigate("/register")}
                    className="cursor-pointer text-sm font-medium bg-emerald-700 text-white px-4 py-2 rounded-lg hover:bg-emerald-800 transition-colors shadow-xs"
                  >
                    Register
                  </button>
                </>
              )}

              {/* Phones and tablets: the links above are hidden, so they live in this menu */}
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-controls="mobile-menu"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                className={`cursor-pointer ${isStaff ? "xl:hidden" : "lg:hidden"} p-2 -mr-2 text-slate-600 hover:text-emerald-700 transition-colors`}
              >
                {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>

          {menuOpen && (
            <nav
              id="mobile-menu"
              className={`${isStaff ? "xl:hidden" : "lg:hidden"} border-t border-slate-100 py-3 flex flex-col`}
            >
              <a href="/" className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors">
                Home
              </a>
              {!isStaff && (
                <>
                  <a
                    href="/#how-it-works"
                    onClick={() => setMenuOpen(false)}
                    className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                  >
                    How it works
                  </a>
                  <Link
                    to="/meals"
                    className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                  >
                    Meals &amp; menus
                  </Link>
                  <Link
                    to="/availability"
                    className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                  >
                    Availability
                  </Link>
                  {user?.role === "hiker" && (
                    <Link
                      to="/my-bookings"
                      className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                    >
                      My bookings
                    </Link>
                  )}
                  {user?.role === "hiker" && (
                    <Link
                      to="/my-hikes"
                      className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                    >
                      My hikes
                    </Link>
                  )}
                </>
              )}
              {isStaff && (
                <>
                  <Link
                    to="/staff/reserve"
                    className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                  >
                    Reserve for a hiker
                  </Link>
                  <Link
                    to="/staff/bookings"
                    className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                  >
                    Bookings
                  </Link>
                  <Link
                    to="/staff/hikes"
                    className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                  >
                    Active hikes
                  </Link>
                  <Link
                    to="/staff/slots"
                    className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                  >
                    Time slots
                  </Link>
                  <Link
                    to="/staff/menus"
                    className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                  >
                    Menus
                  </Link>
                  <Link
                    to="/staff/occupancy"
                    className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                  >
                    Occupancy
                  </Link>
                  {isWarden && (
                    <Link
                      to="/staff/employees"
                      className="px-2 py-2.5 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                    >
                      Employees
                    </Link>
                  )}
                </>
              )}
              {user ? (
                <div className="sm:hidden px-2 pt-3 mt-2 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-500">Signed in as {user.firstName}</p>
                  <p className="text-[11px] font-medium text-slate-400 capitalize">{user.role}</p>
                </div>
              ) : (
                <Link
                  to="/login"
                  className="sm:hidden px-2 py-2.5 mt-2 border-t border-slate-100 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                >
                  Login
                </Link>
              )}
            </nav>
          )}
        </div>
      </header>
    </>
  );
}