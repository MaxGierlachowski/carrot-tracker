import { useCallback } from "react";

import { useApi } from "@/hooks/useApi";
import { api } from "@/lib/api-client";
import { emit } from "@/lib/events";
import type { Invitation } from "@/shared/types";

/**
 * Invitations addressed to the signed-in user. Polls every 30 seconds, only
 * while the tab is visible, since the bell sits on every page.
 */
export function useInvitations() {
  const { data, setData, ...rest } = useApi<Invitation[]>("/api/invitations", {
    refreshOn: ["invitations-changed"],
    pollMs: 30_000,
  });

  const respond = useCallback(
    async (id: string, action: "accept" | "decline") => {
      await api.post(`/api/invitations/${id}/${action}`);
      setData((previous) => (previous ?? []).filter((inv) => inv.id !== id));
      emit("invitations-changed");
    },
    [setData],
  );

  return {
    invitations: data ?? [],
    accept: (id: string) => respond(id, "accept"),
    decline: (id: string) => respond(id, "decline"),
    ...rest,
  };
}
