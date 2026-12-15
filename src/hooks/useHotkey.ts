import { useEffect, useRef } from "react";

/** True while the user is typing, or a dialog has the keyboard. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']")) {
    return true;
  }
  return Boolean(
    document.querySelector("[role='dialog'][data-state='open'], [role='alertdialog']"),
  );
}

/**
 * A single-key shortcut without modifiers, e.g. `useHotkey("n", openForm)`.
 * Ignored while focus is in a field or a dialog is open.
 */
export function useHotkey(key: string, handler: (event: KeyboardEvent) => void): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (event.key.toLowerCase() !== key.toLowerCase()) return;
      if (isTypingTarget(event.target)) return;
      event.preventDefault();
      handlerRef.current(event);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [key]);
}
