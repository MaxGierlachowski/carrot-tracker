/** How many Sheets are open, so nothing else asks for attention on top of one. */
import { useEffect, useSyncExternalStore } from "react";

let count = 0;
const listeners = new Set<() => void>();

function change(by: number) {
  count += by;
  listeners.forEach((listener) => listener());
}

/** Counts the calling Sheet while it is open. */
export function useCountSheet(isOpen: boolean) {
  useEffect(() => {
    if (!isOpen) return;
    change(1);
    return () => change(-1);
  }, [isOpen]);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useIsSheetOpen(): boolean {
  return useSyncExternalStore(subscribe, () => count > 0);
}
