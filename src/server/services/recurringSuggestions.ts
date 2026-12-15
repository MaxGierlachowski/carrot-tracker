/**
 * Recurring-payment suggestions for a tracker: what `@/lib/recurring/detect`
 * finds in the last ~15 months, minus series the tracker already has, minus
 * transfers between own accounts, minus what a member dismissed.
 *
 * Computed on read, never stored, and never turned into a series without the
 * user accepting it.
 */
import type PocketBase from "pocketbase";

import { addDays } from "@/lib/recurring/dates";
import { detectRecurring } from "@/lib/recurring/detect";
import type { Id, RecurringSuggestion, RecurringTemplate } from "@/shared/types";

import * as accountsRepo from "../repositories/accounts";
import * as recurringRepo from "../repositories/recurring";
import * as dismissalsRepo from "../repositories/recurringDismissals";
import * as transactionsRepo from "../repositories/transactions";
import { todayIso } from "./banking/window";
import { convertToRecurring } from "./recurring";
import { detectTransfers } from "./transfers";

/** About fifteen months: enough for a quarterly pattern to repeat five times. */
const LOOKBACK_DAYS = 460;

/** Busy trackers have more rows than the default listing cap. */
const MAX_ROWS = 20_000;

export async function listSuggestions(
  pb: PocketBase,
  trackerId: Id,
  today = todayIso(),
): Promise<RecurringSuggestion[]> {
  const [rows, accounts, series, dismissed] = await Promise.all([
    transactionsRepo.listAll(
      pb,
      { trackerId, startDate: addDays(today, -LOOKBACK_DAYS), endDate: today },
      { expand: false, limit: MAX_ROWS },
    ),
    accountsRepo.listForTracker(pb, trackerId),
    recurringRepo.listForTracker(pb, trackerId),
    dismissalsRepo.listForTracker(pb, trackerId),
  ]);
  const { hiddenIds } = await detectTransfers(pb, trackerId, rows, accounts);

  return detectRecurring(
    rows.filter((r) => !r.recurringId && !hiddenIds.has(r.id)),
    { today, series: activeSeries(series, today), dismissed },
  );
}

const activeSeries = (series: RecurringTemplate[], today: string) =>
  series.filter((s) => !s.endDate || s.endDate >= addDays(today, -LOOKBACK_DAYS));

export async function countSuggestions(pb: PocketBase, trackerId: Id): Promise<number> {
  return (await listSuggestions(pb, trackerId)).length;
}

export interface AcceptOverrides {
  description?: string;
  category?: string;
  amount?: number;
}

/**
 * Turns a suggestion into a series and attaches the rows it was found in.
 * Returns null when the suggestion no longer exists (accepted elsewhere, or
 * the rows changed).
 */
export async function acceptSuggestion(
  pb: PocketBase,
  ctx: { trackerId: Id; userId: Id },
  id: string,
  overrides: AcceptOverrides = {},
): Promise<{ template: RecurringTemplate; attached: number } | null> {
  const suggestion = (await listSuggestions(pb, ctx.trackerId)).find((s) => s.id === id);
  if (!suggestion) return null;

  const rows = await transactionsRepo.getManyByIds(pb, suggestion.transactionIds);
  return convertToRecurring(
    pb,
    {
      trackerId: ctx.trackerId,
      userId: ctx.userId,
      type: suggestion.type,
      description: overrides.description ?? suggestion.description,
      amount: overrides.amount ?? suggestion.amount,
      category: overrides.category ?? suggestion.category,
      frequency: suggestion.frequency,
      interval: suggestion.interval,
      anchorDay: suggestion.anchorDay,
      startDate: suggestion.firstDate,
      accountId: suggestion.accountId,
    },
    rows,
  );
}

export async function dismissSuggestion(
  pb: PocketBase,
  ctx: { trackerId: Id; userId: Id },
  data: Pick<RecurringSuggestion, "merchantKey" | "type" | "amount">,
): Promise<void> {
  await dismissalsRepo.create(pb, { ...ctx, ...data });
}
