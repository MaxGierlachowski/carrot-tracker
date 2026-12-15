/**
 * Runs bank sync in the background of the app server.
 *
 * A tick every quarter hour syncs whichever connections are due. Due-ness is
 * read from each connection's `last_synced`, not from when this process
 * started, so redeploys and restarts do not trigger extra reads: banks allow
 * roughly four unattended reads per account per day under PSD2.
 */
import { env } from "../../env";
import { isBankingConfigured } from "./enableBanking";
import { syncDueConnections } from "./sync";

const TICK_MS = 15 * 60 * 1000;

declare global {
  var __carrotBankSyncTimer: ReturnType<typeof setInterval> | undefined;
}

export function startBankSyncScheduler(): void {
  if (globalThis.__carrotBankSyncTimer) return;
  if (!isBankingConfigured() || env.BANK_SYNC_INTERVAL_MINUTES === 0) return;

  const minAgeMs = env.BANK_SYNC_INTERVAL_MINUTES * 60 * 1000;
  let isRunning = false;
  const tick = async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      const outcomes = await syncDueConnections(minAgeMs);
      for (const o of outcomes) {
        const created = o.accounts.reduce((n, a) => n + a.created, 0);
        const matched = o.accounts.reduce((n, a) => n + a.matched, 0);
        console.warn(
          `[bank-sync] ${o.connectionId}: ${o.status}, ${created} new, ${matched} matched` +
            (o.message ? ` (${o.message})` : ""),
        );
      }
    } catch (err) {
      console.error("[bank-sync] scheduled run failed:", err);
    } finally {
      isRunning = false;
    }
  };

  globalThis.__carrotBankSyncTimer = setInterval(tick, TICK_MS);
  // Do not keep the process alive just for this.
  globalThis.__carrotBankSyncTimer.unref?.();
  setTimeout(tick, 60_000).unref?.();
}
