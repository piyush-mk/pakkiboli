import { useSyncExternalStore } from "react";

/** Must match the `wide` variant in globals.css: tablets, laptops, and phones held sideways. */
const QUERY = "(min-width: 768px), (orientation: landscape) and (max-height: 500px)";

export const useWide = () =>
  useSyncExternalStore(
    (cb) => { const m = matchMedia(QUERY); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => matchMedia(QUERY).matches,
    () => false,
  );
