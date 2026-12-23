/**
 * Connecting a bank from the app: the bank's consent page runs in an in-app
 * browser, the server sends its answer to `carrottracker://bank-callback`, and
 * the app finishes the connection with its own session.
 */
import { type Message, msg, t } from "@/lib/i18n";
import * as WebBrowser from "expo-web-browser";

import { track } from "./analytics";
import { api } from "./api";

export const BANK_RETURN_URL = "carrottracker://bank-callback";

export type ConnectOutcome = "connected" | "cancelled" | "invalid" | "error";

export interface BankAnswer {
  state: string;
  code?: string | null;
  error?: string | null;
}

const outcomeMessages: Record<ConnectOutcome, Message> = {
  connected: msg("Bank connected. Choose which account each bank account books into."),
  cancelled: msg("Bank connection cancelled."),
  invalid: msg("That bank link was not valid. Start again from here."),
  error: msg("The bank connection could not be completed. Try again."),
};

export const describeOutcome = (outcome: ConnectOutcome) => t(outcomeMessages[outcome]);

/** The bank's answer from the return URL, or null when it is not one. */
export function parseBankReturn(url: string): BankAnswer | null {
  if (!url.startsWith(BANK_RETURN_URL)) return null;
  const query = url.split("?")[1] ?? "";
  const params = Object.fromEntries(
    query
      .split("&")
      .filter(Boolean)
      .map((pair) => pair.split("=").map((part) => decodeURIComponent(part.replace(/\+/g, " ")))),
  );
  return params.state ? { state: params.state, code: params.code, error: params.error } : null;
}

// The answer can arrive twice, through the browser session and as a deep link.
const finishing = new Map<string, Promise<ConnectOutcome>>();

/** Hands the bank's answer to the server once, however often it arrives. */
export function completeBankLink(answer: BankAnswer): Promise<ConnectOutcome> {
  let pending = finishing.get(answer.state);
  if (!pending) {
    pending = api
      .post<{ outcome: ConnectOutcome }>("/api/bank/complete", answer)
      .then((r) => r.outcome);
    finishing.set(answer.state, pending);
    // Counted here, once per connection, whichever way the answer came. No bank name is sent.
    pending.then(
      (outcome) =>
        outcome === "connected"
          ? track("bank_connection_completed")
          : track("bank_connection_failed", { reason: outcome }),
      () => track("bank_connection_failed", { reason: "error" }),
    );
  }
  return pending;
}

/** Opens the bank's consent page and waits for its answer. */
export async function connectBank(bank: { name: string; country: string }) {
  track("bank_connection_started");
  const { url, connectionId } = await api
    .post<{ url: string; connectionId: string }>("/api/bank/connections", {
      bankName: bank.name,
      country: bank.country,
      client: "app",
    })
    .catch((err: unknown) => {
      track("bank_connection_failed", { reason: "error" });
      throw err;
    });
  const result = await WebBrowser.openAuthSessionAsync(url, BANK_RETURN_URL);
  const answer = result.type === "success" ? parseBankReturn(result.url) : null;
  if (answer) return completeBankLink(answer);
  // Closed before the bank answered: drop the half-made connection.
  await api.delete(`/api/bank/connections/${connectionId}`).catch(() => {});
  track("bank_connection_failed", { reason: "cancelled" });
  return "cancelled";
}
