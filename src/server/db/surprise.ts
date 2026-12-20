import type PocketBase from "pocketbase";
import { getTokenPayload } from "pocketbase";

import { f, isEmpty, or } from "./filter";

/** The user a client acts as, or null for the superuser client, which sees everything. */
export function viewerOf(pb: PocketBase): string | null {
  const store = pb.authStore;
  if (!store.isValid || store.isSuperuser) return null;
  const id = store.record?.id ?? getTokenPayload(store.token).id;
  return typeof id === "string" ? id : null;
}

/** Rows `viewer` may see in full: no surprise, a revealed one, or their own. */
export function notHiddenFrom(viewer: string | null, ownerField: string): string | null {
  if (!viewer) return null;
  return or(
    isEmpty("surprise_until"),
    "surprise_until <= @todayStart",
    f(`${ownerField} = {:viewer}`, { viewer }),
  );
}
