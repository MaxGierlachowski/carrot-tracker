import { t } from "@/lib/i18n";
import { useUpdatePrompt } from "@mxgi/app-kit/native";
import type { UpdateOffer } from "@mxgi/app-kit/updates";
import { useSegments } from "expo-router";
import { useEffect } from "react";

import { analyticsAvailable, useAnalytics } from "~/lib/analytics";
import { confirm } from "~/lib/feedback";
import { useIsSheetOpen } from "~/lib/openSheets";
import { DEMO_SESSION, useSession } from "~/lib/session";
import { updater } from "~/lib/updates";

/** On a tab with nothing open: no form, sheet or first question. */
function useIsCalm(): boolean {
  const [root] = useSegments() as string[];
  const { consent } = useAnalytics();
  const isSheetOpen = useIsSheetOpen();
  return root === "(tabs)" && !(analyticsAvailable && consent === null) && !isSheetOpen;
}

async function ask(offer: UpdateOffer) {
  const isRestart = offer.kind === "restart";
  const isAccepted = await confirm({
    title: isRestart ? t("Update ready") : t("Update available"),
    message: isRestart
      ? t("Carrot Tracker restarts briefly to finish the update.")
      : t("A new version of Carrot Tracker is ready."),
    confirmLabel: isRestart ? t("Restart") : t("Update"),
    cancelLabel: t("Later"),
  });
  if (isAccepted) await updater.accept(offer);
}

/** Looks for a newer version on start and on every return, and offers it at a calm moment. */
export function AppUpdates() {
  const isCalm = useIsCalm();
  const { jar } = useSession();
  // Not before signing in, and never in the demo, which promises to ask no server.
  const canCheck = Boolean(jar.pb_auth) && jar.pb_auth !== DEMO_SESSION;
  const { asking } = useUpdatePrompt(updater, { enabled: canCheck, calm: isCalm });

  useEffect(() => {
    if (!asking) return;
    void ask(asking);
    // From here on it is the dialog's.
    updater.dismiss();
  }, [asking]);

  return null;
}
