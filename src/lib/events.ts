/**
 * The cross-island event bus.
 *
 * Astro islands are separate React roots and cannot share state directly, so
 * one island tells the others to refetch by dispatching a window event.
 *
 * The names used to be bare string literals scattered across roughly forty call
 * sites, which meant a typo failed silently and a rename broke refreshing with
 * nothing to catch it. Going through `emit` and `onAppEvent` makes the set of
 * names a closed, checkable type.
 */

export const APP_EVENTS = [
  /** A transaction was created, edited or removed. */
  "transactions-changed",
  /** A recurring series was created, edited or removed. */
  "recurring-changed",
  /** The date range or account filter changed. */
  "filters-changed",
  /** The active tracker changed. */
  "tracker-changed",
  /** An account was created, renamed or removed. */
  "accounts-changed",
  /** An invitation was sent, accepted, declined or revoked. */
  "invitations-changed",
  /**
   * Something asked for the "new transaction" form: the N shortcut or an Add
   * button. Detail: `{ type?: "expense" | "income" }`.
   */
  "new-transaction-requested",
] as const;

export type AppEvent = (typeof APP_EVENTS)[number];

/** Tells every listening island that something changed. */
export function emit(event: AppEvent, detail?: unknown): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(event, { detail }));
}

/**
 * Subscribes to one or more app events. Returns the unsubscribe function, so a
 * `useEffect` can return it directly:
 *
 *   useEffect(() => onAppEvent(["transactions-changed"], refetch), [refetch]);
 */
export function onAppEvent(
  events: readonly AppEvent[],
  handler: (detail: unknown) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (e: Event) => handler((e as CustomEvent).detail);
  for (const event of events) window.addEventListener(event, listener);
  return () => {
    for (const event of events) window.removeEventListener(event, listener);
  };
}
