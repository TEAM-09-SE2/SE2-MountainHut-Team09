import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

//A modal dialog: the page behind can't be scrolled, clicked or reached with Tab or a screen reader.
//The focus starts on `initialFocusRef` (or the panel) and goes back to the opener when it closes.
//Escape or a click outside calls `onClose`, except while `busy`. With `closeOnOutsideClick`
//false only Escape and the dialog's own buttons close it.
export default function ModalDialog({
  role = "dialog",
  labelledBy,
  describedBy,
  initialFocusRef,
  returnFocusRef,
  busy = false,
  closeOnOutsideClick = true,
  onClose,
  className = "max-w-md",
  children,
}) {
  const overlayRef = useRef(null);
  const backdropRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => {
    const opener = document.activeElement;
    const appRoot = document.getElementById("root");
    //A dialog can open over another one (an MH-24 alert over a page's dialog): the page behind
    //stays locked until the dialog that locked it closes
    const pageWasLocked = appRoot?.hasAttribute("inert");
    const { overflow, paddingRight } = document.body.style;
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    appRoot?.setAttribute("inert", "");
    (initialFocusRef?.current ?? panelRef.current)?.focus();

    return () => {
      if (!pageWasLocked) appRoot?.removeAttribute("inert");
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      //Back to the button that opened the dialog, or to a fallback when that button is gone
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      else returnFocusRef?.current?.focus();
    };
    //Runs once: the focus and the page lock belong to the whole life of the dialog
  }, []);

  useEffect(() => {
    const overlay = overlayRef.current;
    const backdrop = backdropRef.current;
    const close = () => {
      if (!busy) onClose();
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      } else if (event.key === "Tab") {
        keepFocusInside(event, panelRef.current);
      }
    };
    const handleOutsideClick = (event) => {
      if (closeOnOutsideClick && event.target === backdrop) close();
    };

    overlay.addEventListener("keydown", handleKeyDown);
    backdrop.addEventListener("mousedown", handleOutsideClick);
    return () => {
      overlay.removeEventListener("keydown", handleKeyDown);
      backdrop.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [busy, closeOnOutsideClick, onClose]);

  //The overlay scrolls, so a dialog taller than the screen (big text zoom, phone in landscape)
  //can still be read to the end
  return createPortal(
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50"
    >
      <div
        ref={backdropRef}
        className="flex min-h-full items-center justify-center p-4"
      >
        <div
          ref={panelRef}
          role={role}
          aria-modal="true"
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          aria-busy={busy}
          tabIndex={-1}
          className={`w-full rounded-2xl bg-white shadow-xl outline-none ${className}`}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function keepFocusInside(event, panel) {
  const focusable = [...panel.querySelectorAll(FOCUSABLE)];
  if (focusable.length === 0) {
    event.preventDefault();
    return;
  }
  const first = focusable[0];
  const last = focusable.at(-1);
  const active = document.activeElement;
  const inside = panel.contains(active);
  if (event.shiftKey && (!inside || active === panel || active === first)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (!inside || active === last)) {
    event.preventDefault();
    first.focus();
  }
}
