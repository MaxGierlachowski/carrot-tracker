/**
 * Bank-sync tools: see which banks are connected and pull new bookings now.
 * Connecting a bank needs the user at their bank's login page, so that stays
 * in the web UI.
 */
import * as z from "zod/v4";

import * as accountsRepo from "../repositories/accounts";
import * as banking from "../repositories/banking";
import { isBankingConfigured } from "../services/banking/enableBanking";
import { syncConnection } from "../services/banking/sync";
import { type McpTool, ToolError } from "./protocol";
import type { McpContext } from "./tools";

const tool = <S extends z.ZodType>(t: McpTool<McpContext, S>): McpTool<McpContext, S> => t;

const listBankConnections = tool({
  name: "list_bank_connections",
  title: "List connected banks",
  description:
    "Banks connected for automatic sync, their consent status and expiry, when they last " +
    "synced, and which tracker account each bank account (e.g. each N26 Space) imports into.",
  annotations: { readOnlyHint: true },
  input: z.object({}),
  async run(_args, ctx) {
    if (!isBankingConfigured()) return { configured: false, connections: [] };
    const [connections, accounts] = await Promise.all([
      banking.listForTracker(ctx.pb, ctx.trackerId),
      accountsRepo.listForTracker(ctx.pb, ctx.trackerId),
    ]);
    return {
      configured: true,
      connections: connections.map((c) => ({
        id: c.id,
        bank: c.bankName,
        status: c.status,
        consentValidUntil: c.validUntil,
        lastSynced: c.lastSynced,
        lastError: c.lastError,
        accounts: c.accounts.map((a) => ({
          name: a.name,
          iban: a.iban,
          importsInto: accounts.find((x) => x.id === a.accountId)?.name ?? null,
          syncEnabled: a.syncEnabled,
          lastSynced: a.lastSynced,
          lastError: a.lastError,
        })),
      })),
    };
  },
});

const syncBanks = tool({
  name: "sync_bank_accounts",
  title: "Sync bank transactions now",
  description:
    "Fetches new bookings from connected banks right away instead of waiting for the next " +
    "scheduled sync. Matching bookings reconcile existing transactions (e.g. subscription " +
    "payments); the rest are added and categorized. Banks limit unattended reads to about " +
    "four a day, so do not call this repeatedly.",
  input: z.object({
    connectionId: z
      .string()
      .regex(/^[a-z0-9]{15}$/)
      .optional()
      .describe("Only this connection. Defaults to every active one."),
  }),
  async run(args, ctx) {
    if (!isBankingConfigured()) throw new ToolError("Bank sync is not set up on this server.");
    const connections = (await banking.listForTracker(ctx.pb, ctx.trackerId)).filter(
      (c) => c.status === "active" && (!args.connectionId || c.id === args.connectionId),
    );
    if (!connections.length) {
      throw new ToolError(
        "No active bank connection. Connect one in Settings → Integrations, or reconnect an expired one.",
      );
    }
    // The sync itself checks membership again and runs as the consenting user.
    const outcomes = [];
    for (const c of connections)
      outcomes.push({ bank: c.bankName, ...(await syncConnection(c.id)) });
    return outcomes;
  },
});

export const bankTools: ReadonlyArray<McpTool<McpContext, z.ZodType>> = [
  listBankConnections,
  syncBanks,
];
