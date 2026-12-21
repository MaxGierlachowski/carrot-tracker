/**
 * Turns Enable Banking transactions into the shape the importer works with.
 *
 * Pure, so the awkward parts of bank data -- missing ids, pending rows, the
 * counterparty living in a different field depending on direction -- are
 * covered by unit tests rather than discovered against a real account.
 */
import { createHash } from "node:crypto";

import { type Message, msg, t } from "@/lib/i18n";
import type { TransactionType } from "@/shared/types";

import type { EbAccount, EbBalance, EbTransaction } from "./enableBanking";

export interface BankRow {
  /** Stable per account; the sync's idempotency key. */
  externalId: string;
  type: TransactionType;
  /** Positive magnitude. */
  amount: number;
  date: string;
  /** Who the money went to or came from; what matching and merchants key on. */
  description: string;
  currency: string;
  /** The bank's remittance information, whitespace-collapsed and capped. */
  remittance: string | null;
}

const MAX_DESCRIPTION = 200;

/** Matches the `transactions.remittance` field limit. */
const MAX_REMITTANCE = 500;

const clean = (s: string | null | undefined): string => (s ?? "").replace(/\s+/g, " ").trim();

/**
 * The counterparty for a debit is the creditor, for a credit the debtor. The
 * name alone is the description when there is one: matching compares whole
 * descriptions, and a recurring "Netflix" should match a booking from
 * "Netflix", not "Netflix · NFLX REF 8823 ...". Remittance text is the
 * fallback for bookings with no counterparty (card payments at some banks,
 * fees, interest).
 */
export function describe(tx: EbTransaction): string {
  const party = clean(tx.credit_debit_indicator === "DBIT" ? tx.creditor?.name : tx.debtor?.name);
  const remittance = clean((tx.remittance_information ?? []).join(" "));
  const text =
    party ||
    remittance ||
    clean(tx.bank_transaction_code?.description) ||
    clean(tx.note) ||
    "Bank transaction";
  return text.length > MAX_DESCRIPTION ? `${text.slice(0, MAX_DESCRIPTION - 1)}…` : text;
}

/** The remittance lines as one string, or null when the bank sent none. */
export function remittanceOf(tx: EbTransaction): string | null {
  const text = clean((tx.remittance_information ?? []).join(" "));
  if (!text) return null;
  return text.length > MAX_REMITTANCE ? `${text.slice(0, MAX_REMITTANCE - 1)}…` : text;
}

/**
 * The bank's id for the booking, or a content hash when it gives none. A hash
 * of date, amount, direction and text is stable across repeated reads, which
 * is all idempotency needs; two genuinely identical bookings on one day would
 * collapse, which is the lesser evil next to importing every booking twice.
 */
export function externalIdFor(tx: EbTransaction): string {
  const id = clean(tx.entry_reference) || clean(tx.transaction_id);
  if (id) return id.slice(0, 255);
  const fingerprint = [
    tx.booking_date ?? tx.value_date ?? tx.transaction_date ?? "",
    tx.transaction_amount.amount,
    tx.transaction_amount.currency,
    tx.credit_debit_indicator,
    clean(tx.creditor?.name),
    clean(tx.debtor?.name),
    clean((tx.remittance_information ?? []).join(" ")),
    clean(tx.reference_number),
  ].join("|");
  return `h:${createHash("sha256").update(fingerprint).digest("hex").slice(0, 40)}`;
}

/** A pending booking can still change or vanish, so only booked ones import. */
export function isBooked(tx: EbTransaction): boolean {
  return !tx.status || tx.status === "BOOK";
}

/**
 * N26 reports a released card hold (an expired or cancelled authorisation, or
 * the unused part of one) as a booked credit with ISO code PMNT-MCRD-DAJT and
 * the same entry reference as the hold. Hold and release only ever cancel
 * out: neither is on the statement. Real card refunds carry PMNT-MCRD-OTHR.
 * https://github.com/n26/psd2-tpp-docs/blob/main/doc/assets/openapi/additional_api_spec.md
 */
export function isReleasedHold(tx: EbTransaction): boolean {
  const code = tx.bank_transaction_code;
  const text = [code?.code, code?.sub_code, code?.description].map(clean).join(" ");
  return /(^|[\s-])DAJT($|[\s-])/i.test(text);
}

const toCents = (amount: string) => Math.round(Math.abs(Number(amount)) * 100);

export interface HeldAmount {
  hold: number;
  /** The hold minus what was released, 0 when nothing is left. */
  remainder: number;
}

/**
 * Released card holds by bank id, in euros. Only holds whose release is in the
 * same batch are listed.
 */
export function heldRemainders(txs: readonly EbTransaction[]): Map<string, HeldAmount> {
  const released = new Map<string, number>();
  for (const tx of txs) {
    if (!isBooked(tx) || !isReleasedHold(tx)) continue;
    const id = externalIdFor(tx);
    released.set(id, (released.get(id) ?? 0) + toCents(tx.transaction_amount.amount));
  }
  const remainders = new Map<string, HeldAmount>();
  for (const tx of txs) {
    const id = externalIdFor(tx);
    if (!released.has(id) || tx.credit_debit_indicator !== "DBIT" || isReleasedHold(tx)) continue;
    const hold = toCents(tx.transaction_amount.amount);
    remainders.set(id, {
      hold: hold / 100,
      remainder: Math.max(0, hold - released.get(id)!) / 100,
    });
  }
  return remainders;
}

export function toBankRow(tx: EbTransaction): BankRow | null {
  const date = tx.booking_date ?? tx.value_date ?? tx.transaction_date;
  if (!date || !/^\d{4}-\d{2}-\d{2}/.test(date)) return null;

  // Some banks send a signed amount in addition to the indicator.
  const amount = Math.round(Math.abs(Number(tx.transaction_amount.amount)) * 100) / 100;
  if (!Number.isFinite(amount) || amount === 0) return null;

  return {
    externalId: externalIdFor(tx),
    type: tx.credit_debit_indicator === "CRDT" ? "income" : "expense",
    amount,
    date: date.slice(0, 10),
    description: describe(tx),
    currency: tx.transaction_amount.currency,
    remittance: remittanceOf(tx),
  };
}

/**
 * Booked, well-formed rows, deduplicated by external id within the batch, with
 * released card holds netted out.
 */
export function normalizeTransactions(txs: readonly EbTransaction[]): BankRow[] {
  const remainders = heldRemainders(txs);
  const seen = new Set<string>();
  const out: BankRow[] = [];
  for (const tx of txs) {
    if (!isBooked(tx) || isReleasedHold(tx)) continue;
    const row = toBankRow(tx);
    if (!row || seen.has(row.externalId)) continue;
    seen.add(row.externalId);
    // A card hold counts only with what its release left of it.
    const held = remainders.get(row.externalId);
    if (held?.remainder === 0) continue;
    out.push(held ? { ...row, amount: held.remainder } : row);
  }
  return out;
}

/**
 * A readable name for an account. Under PSD2 `name` is the account holder's
 * name, the same on every account of one login, so the bank's product name
 * and its free-text details say more: that is where a Space or a savings
 * account tells itself apart. The holder name is the last resort.
 */
export function accountLabel(account: EbAccount): string {
  const holder = clean(account.name);
  const distinct = [clean(account.product), clean(account.details)].find(
    (s) => s && s.toLowerCase() !== holder.toLowerCase(),
  );
  const iban = account.account_id?.iban?.replace(/\s+/g, "");
  return (
    distinct ||
    holder ||
    (iban ? t("Account …{digits}", { digits: iban.slice(-4) }) : t("Bank account"))
  );
}

/** What else the bank says about the account, beyond its label, for display. */
export function accountDetails(account: EbAccount): string | null {
  const label = accountLabel(account).toLowerCase();
  const kind = account.cash_account_type
    ? CASH_ACCOUNT_TYPES[account.cash_account_type]
    : undefined;
  const parts = [clean(account.product), clean(account.details), kind ? t(kind) : ""].filter(
    (s, i, all) => s && s.toLowerCase() !== label && all.indexOf(s) === i,
  );
  return parts.length ? parts.join(" · ").slice(0, 255) : null;
}

/** ISO 20022 cash account type codes, the common ones. */
const CASH_ACCOUNT_TYPES: Record<string, Message> = {
  CACC: msg("Current account"),
  SVGS: msg("Savings"),
  CARD: msg("Card account"),
  LOAN: msg("Loan"),
  MOMA: msg("Money market"),
  TRAS: msg("Cash trading"),
};

/**
 * Banks report several balances (booked, available, expected...). Prefer what
 * the account holder sees in their banking app: the interim available
 * balance, then the closing ones.
 */
const BALANCE_PREFERENCE = ["ITAV", "CLAV", "XPCD", "ITBD", "CLBD", "OPBD", "OTHR"];

export function pickBalance(
  balances: readonly EbBalance[],
): { amount: number; currency: string; at: string | null } | null {
  const usable = balances.filter((b) => Number.isFinite(Number(b.balance_amount?.amount)));
  if (!usable.length) return null;
  const rank = (b: EbBalance) => {
    const i = BALANCE_PREFERENCE.indexOf(b.balance_type ?? "");
    return i === -1 ? BALANCE_PREFERENCE.length : i;
  };
  const best = [...usable].sort((a, b) => rank(a) - rank(b))[0];
  return {
    amount: Number(best.balance_amount.amount),
    currency: best.balance_amount.currency,
    at: best.last_change_date_time || best.reference_date || null,
  };
}

export function accountIban(account: EbAccount): string | null {
  const iban = account.account_id?.iban?.replace(/\s+/g, "").toUpperCase();
  return iban || null;
}
