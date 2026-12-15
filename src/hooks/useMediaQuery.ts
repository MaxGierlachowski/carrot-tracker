import { useSyncExternalStore } from "react";

/** Live result of a CSS media query. False on the server. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The sidebar breakpoint: `lg`, 1024px. */
export const desktopQuery = "(min-width: 1024px)";

export function useIsDesktop(): boolean {
  return useMediaQuery(desktopQuery);
}
