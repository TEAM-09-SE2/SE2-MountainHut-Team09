import { useEffect } from "react";

/**
 * Shared behaviour of the modal dialogs: while open, the page behind can't be scrolled, clicked or
 * reached with Tab or a screen reader; the focus starts on `initialFocusRef` and goes back to the
 * element that opened the dialog (or to `returnFocusRef` when that element is gone).
 * Returns the keydown handler for the dialog: Escape calls `onEscape`, Tab stays inside `panelRef`.
 */
export default function useModalDialog({ panelRef, initialFocusRef, returnFocusRef, onEscape }) {
  useEffect(() => {
    const opener = document.activeElement;
    const appRoot = document.getElementById("root");
    const { overflow, paddingRight } = document.body.style;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    appRoot?.setAttribute("inert", "");
    initialFocusRef.current?.focus();

    return () => {
      appRoot?.removeAttribute("inert");
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      else returnFocusRef?.current?.focus();
    };
  }, [initialFocusRef, returnFocusRef]);

  return (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onEscape();
      return;
    }
    if (event.key !== "Tab") return;

    //Tab and Shift+Tab go round the dialog's own buttons and links
    const focusable = [...panelRef.current.querySelectorAll("a[href], button:not([disabled])")];
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const inside = panelRef.current.contains(document.activeElement);
    if (event.shiftKey && (!inside || document.activeElement === first)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
      event.preventDefault();
      first.focus();
    }
  };
}
