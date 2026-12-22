/** The bank statement the demo imports in place of a file, matched like a real one. */
import { shiftDays } from "@/lib/dates";
import { getLanguage } from "@/lib/i18n";
import { suggestCategory } from "@/lib/matching-score";
import { assign, type Booking, PLAIN_TOLERANCE_DAYS, plainAmountBand } from "@/lib/recurring/match";
import type { StatementRow, UploadResponse } from "@/lib/statementImport";

import { present } from "./book";
import { type DemoState, today } from "./seed";

export function sampleStatement(state: DemoState): UploadResponse {
  const text = (en: string, de: string) => (getLanguage() === "de" ? de : en);
  const booking = (
    description: string,
    amount: number,
    offset: number,
    type: Booking["type"] = "expense",
  ): Booking => ({ description, amount, type, date: shiftDays(today(), offset) });

  // The last two are bookings the tracker already has.
  const bookings = [
    booking(text("Flower Shop Tulip", "Blumenladen Tulpe"), 21.5, -2),
    booking(text("Hardware Store Hammer", "Baumarkt Hammer"), 43.2, -4),
    booking(text("Ice Cream Parlour", "Eisdiele Venezia"), 7.2, -5),
    booking(text("Flea market sale", "Verkauf Flohmarkt"), 45, -6, "income"),
    booking(text("Sneaker Corner", "Turnschuh Ecke"), 89.95, -24),
    booking(text("Maker Fair", "Kreativmarkt"), 34, -5),
  ];
  const expectations = state.transactions.map((tx) => ({
    date: tx.date,
    amount: tx.amount,
    type: tx.type,
    descriptions: [tx.description],
    toleranceDays: PLAIN_TOLERANCE_DAYS,
    amountBand: plainAmountBand(tx.amount),
  }));
  const pairs = new Map(assign(bookings, expectations).map((pair) => [pair.booking, pair]));

  const rows = bookings.map(({ type, amount, date, description }, index): StatementRow => {
    const signed = type === "expense" ? -amount : amount;
    const pair = pairs.get(index);
    return {
      csvTransaction: { date, description, amount: signed },
      type,
      matched: pair ? present(state, state.transactions[pair.expectation]!) : null,
      confidence: pair?.score ?? 0,
      suggestedCategory: suggestCategory(description, type === "income") ?? "other",
      categorySource: "ai",
      categoryStatus: "suggested",
    };
  });
  return {
    totalTransactions: rows.length,
    matched: rows.filter((row) => row.matched),
    unmatched: rows.filter((row) => !row.matched),
    errors: [],
    aiEnabled: state.settings.aiEnabled,
    aiStatus: "ok",
  };
}
