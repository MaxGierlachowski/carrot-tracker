import { t } from "@/lib/i18n";
import { useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { AppState, Keyboard } from "react-native";

import { analyticsAvailable, useAnalytics } from "~/lib/analytics";
import { confirm } from "~/lib/feedback";
import { useIsSheetOpen } from "~/lib/openSheets";
import { DEMO_SESSION, useSession } from "~/lib/session";
import {
  type AppUpdate,
  findUpdate,
  onPlayDownload,
  openUpdatePage,
  rememberAsked,
  restartToUpdate,
  restartUpdate,
  startPlayUpdate,
} from "~/lib/updates";

/** Coming back sooner than this does not look again. */
const CHECK_GAP_MS = 15 * 60_000;
/** Nothing may have happened for this long, so the question never lands in a transition. */
const CALM_MS = 1000;

function useIsKeyboardOpen(): boolean {
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setIsOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setIsOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return isOpen;
}

/** On a tab with nothing open: no form, sheet, keyboard or first question. */
function useIsCalm(): boolean {
  const [root] = useSegments() as string[];
  const { consent } = useAnalytics();
  const isSheetOpen = useIsSheetOpen();
  const isKeyboardOpen = useIsKeyboardOpen();
  return (
    root === "(tabs)" &&
    !(analyticsAvailable && consent === null) &&
    !isSheetOpen &&
    !isKeyboardOpen
  );
}

const askToOpenPage = async (update: AppUpdate) => {
  const isAccepted = await confirm({
    title: t("Update available"),
    message: t("A new version of Carrot Tracker is ready."),
    confirmLabel: t("Update"),
    cancelLabel: t("Later"),
  });
  if (isAccepted) await openUpdatePage(update);
};

async function offer(update: AppUpdate) {
  await rememberAsked(update);
  if (update.kind === "page") return askToOpenPage(update);
  if (update.kind === "play") {
    if (!(await startPlayUpdate())) await askToOpenPage(update);
    return;
  }
  const isAccepted = await confirm({
    title: t("Update ready"),
    message: t("Carrot Tracker restarts briefly to finish the update."),
    confirmLabel: t("Restart"),
    cancelLabel: t("Later"),
  });
  if (isAccepted) await restartToUpdate();
}

/** Looks for a newer version on start and on every return, and offers it at a calm moment. */
export function AppUpdates() {
  const [update, setUpdate] = useState<AppUpdate | null>(null);
  const isCalm = useIsCalm();
  const { jar } = useSession();
  // Not before signing in, and never in the demo, which promises to ask no server.
  const canCheck = Boolean(jar.pb_auth) && jar.pb_auth !== DEMO_SESSION;

  useEffect(() => {
    if (!canCheck) return;
    let isStopped = false;
    let checkedAt = 0;
    const check = async () => {
      if (Date.now() - checkedAt < CHECK_GAP_MS) return;
      checkedAt = Date.now();
      const found = await findUpdate();
      if (found && !isStopped) setUpdate(found);
    };
    void check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      // One that waited while the app was away gets its turn again.
      setUpdate((waiting) => waiting && { ...waiting });
      void check();
    });
    const stopListening = onPlayDownload(() => setUpdate(restartUpdate));
    return () => {
      isStopped = true;
      subscription.remove();
      stopListening();
    };
  }, [canCheck]);

  useEffect(() => {
    if (!update || !isCalm || !canCheck) return;
    const timer = setTimeout(() => {
      if (AppState.currentState !== "active") return;
      setUpdate(null);
      void offer(update);
    }, CALM_MS);
    return () => clearTimeout(timer);
  }, [update, isCalm, canCheck]);

  return null;
}
