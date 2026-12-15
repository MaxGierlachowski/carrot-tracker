/**
 * Compatibility barrel. Each collection now has its own module; import from
 * those (`./trips`, `./invitations`, ...) rather than from here. Kept so code
 * written against the old grouped module keeps compiling.
 */
export type { CategorizationEntry } from "./categorizationLog";
export * as categorizationLog from "./categorizationLog";
export * as invitations from "./invitations";
export type { TrackerSettingsInput } from "./trackerSettings";
export * as trackerSettings from "./trackerSettings";
export type { TransferLink } from "./transferLinks";
export * as transferLinks from "./transferLinks";
export type { TripInput } from "./trips";
export * as trips from "./trips";
