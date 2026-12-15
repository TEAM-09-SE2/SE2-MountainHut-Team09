//Hook that tells whether a CSS media query matches, and updates when the window is resized.
//The occupancy page uses it to switch between the week grid and the list of days.
import { useEffect, useState } from "react";

const matches = (query, fallback) =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(query).matches
    : fallback;

//Whether a CSS media query matches, updated when the window changes.
//Without matchMedia (e.g. jsdom) it returns `fallback`.
export function useMediaQuery(query, fallback = true) {
  const [isMatch, setIsMatch] = useState(() => matches(query, fallback));

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const list = window.matchMedia(query);
    const update = () => setIsMatch(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);

  return isMatch;
}
