import { describe as group, expect, it } from "vitest";

import type { EbTransaction } from "./enableBanking";
import {
  accountDetails,
  accountLabel,
  describe,
  externalIdFor,
  heldRemainders,
  isReleasedHold,
  normalizeTransactions,
  pickBalance,
  remittanceOf,
  toBankRow,
} from "./normalize";

const base: EbTransaction = {
  entry_reference: "E1",
  transaction_amount: { amount: "12.99", currency: "EUR" },
  credit_debit_indicator: "DBIT",
  status: "BOOK",
  booking_date: "2026-12-01",
  creditor: { name: "Netflix International B.V." },
  debtor: { name: "Max Mustermann" },
  remittance_information: ["NFLX 8823", "Monthly"],
};

group("bank transaction normalization", () => {
  it("maps a debit to an expense named after the creditor", () => {
    expect(toBankRow(base)).toEqual({
      externalId: "E1",
      type: "expense",
      amount: 12.99,
      date: "2026-12-01",
      description: "Netflix International B.V.",
      currency: "EUR",
      remittance: "NFLX 8823 Monthly",
    });
  });

  it("keeps the remittance text, capped at 500 characters", () => {
    expect(remittanceOf({ ...base, remittance_information: [] })).toBeNull();
    expect(remittanceOf({ ...base, remittance_information: ["  a  ", "b\n c"] })).toBe("a b c");
    const long = remittanceOf({ ...base, remittance_information: ["x".repeat(800)] });
    expect(long).toHaveLength(500);
    expect(long?.endsWith("…")).toBe(true);
  });

  it("maps a credit to an income named after the debtor", () => {
    const row = toBankRow({
      ...base,
      credit_debit_indicator: "CRDT",
      creditor: { name: "Max Mustermann" },
      debtor: { name: "ACME GmbH" },
    });
    expect(row?.type).toBe("income");
    expect(row?.description).toBe("ACME GmbH");
  });

  it("falls back to remittance text when there is no counterparty", () => {
    expect(describe({ ...base, creditor: null })).toBe("NFLX 8823 Monthly");
    expect(describe({ ...base, creditor: null, remittance_information: [] })).toBe(
      "Bank transaction",
    );
  });

  it("takes the magnitude of a signed amount", () => {
    const row = toBankRow({ ...base, transaction_amount: { amount: "-45.10", currency: "EUR" } });
    expect(row?.amount).toBe(45.1);
  });

  it("uses value date when booking date is missing, and rejects rows with neither", () => {
    expect(toBankRow({ ...base, booking_date: null, value_date: "2026-11-30" })?.date).toBe(
      "2026-11-30",
    );
    expect(toBankRow({ ...base, booking_date: null })).toBeNull();
  });

  it("hashes a stable id when the bank sends none", () => {
    const noId = { ...base, entry_reference: null, transaction_id: null };
    const a = externalIdFor(noId);
    expect(a).toMatch(/^h:[0-9a-f]{40}$/);
    expect(externalIdFor({ ...noId })).toBe(a);
    expect(
      externalIdFor({ ...noId, transaction_amount: { amount: "13", currency: "EUR" } }),
    ).not.toBe(a);
  });

  it("skips pending rows and duplicates within one batch", () => {
    const rows = normalizeTransactions([
      base,
      { ...base },
      { ...base, entry_reference: "E2", status: "PDNG" },
      { ...base, entry_reference: "E3", transaction_amount: { amount: "0", currency: "EUR" } },
      { ...base, entry_reference: "E4" },
    ]);
    expect(rows.map((r) => r.externalId)).toEqual(["E1", "E4"]);
  });

  it("skips released card holds but keeps real card refunds", () => {
    const credit: EbTransaction = {
      ...base,
      credit_debit_indicator: "CRDT",
      remittance_information: ["UBR* PENDING.UBER.COM"],
    };
    const released = { description: "", code: "MCRD", sub_code: "DAJT" };
    expect(isReleasedHold({ ...credit, bank_transaction_code: released })).toBe(true);
    expect(
      isReleasedHold({ ...credit, bank_transaction_code: { description: "PMNT-MCRD-DAJT" } }),
    ).toBe(true);
    expect(
      isReleasedHold({ ...credit, bank_transaction_code: { code: "MCRD", sub_code: "OTHR" } }),
    ).toBe(false);
    expect(
      isReleasedHold({ ...credit, bank_transaction_code: { description: "Adjustment" } }),
    ).toBe(false);
    expect(isReleasedHold(credit)).toBe(false);

    const rows = normalizeTransactions([
      { ...credit, entry_reference: "HOLD", bank_transaction_code: released },
      { ...credit, entry_reference: "REFUND", bank_transaction_code: { sub_code: "OTHR" } },
      { ...base, entry_reference: "CHARGE", bank_transaction_code: { sub_code: "POSD" } },
    ]);
    expect(rows.map((r) => r.externalId)).toEqual(["REFUND", "CHARGE"]);
  });

  it("nets a released card hold against the hold with the same bank id", () => {
    const released = { code: "MCRD", sub_code: "DAJT" };
    const hold = (id: string, amount: string): EbTransaction => ({
      ...base,
      entry_reference: id,
      transaction_amount: { amount, currency: "EUR" },
      bank_transaction_code: { code: "MCRD", sub_code: "UPCT" },
    });
    const release = (id: string, amount: string): EbTransaction => ({
      ...hold(id, amount),
      credit_debit_indicator: "CRDT",
      bank_transaction_code: released,
    });
    const txs = [
      release("FULL", "36.08"),
      hold("FULL", "36.08"),
      hold("PART", "50.00"),
      release("PART", "12.50"),
      hold("OPEN", "18.71"),
    ];

    expect(heldRemainders(txs)).toEqual(
      new Map([
        ["FULL", { hold: 36.08, remainder: 0 }],
        ["PART", { hold: 50, remainder: 37.5 }],
      ]),
    );
    expect(normalizeTransactions(txs).map((r) => [r.externalId, r.amount])).toEqual([
      ["PART", 37.5],
      ["OPEN", 18.71],
    ]);
  });

  it("names an account by its product or details before the holder name", () => {
    const holder = "MAXIMILIAN MUSTERMANN";
    expect(accountLabel({ uid: "u", name: holder, product: "Urlaub" })).toBe("Urlaub");
    expect(accountLabel({ uid: "u", name: holder, details: "Girokonto" })).toBe("Girokonto");
    // A product that only repeats the holder name says nothing new.
    expect(accountLabel({ uid: "u", name: holder, product: holder.toLowerCase() })).toBe(holder);
    expect(accountLabel({ uid: "u", name: holder })).toBe(holder);
    expect(accountLabel({ uid: "u", account_id: { iban: "AT61 1904 3002 3457 3201" } })).toBe(
      "Account …3201",
    );
    expect(accountLabel({ uid: "u" })).toBe("Bank account");
  });

  it("lists the remaining bank-provided facts without repeating the label", () => {
    expect(
      accountDetails({
        uid: "u",
        name: "HOLDER",
        product: "Space",
        details: "Space",
        cash_account_type: "SVGS",
      }),
    ).toBe("Savings");
    expect(accountDetails({ uid: "u", name: "HOLDER" })).toBeNull();
    expect(accountDetails({ uid: "u", product: "Girokonto", details: "Hauptkonto" })).toBe(
      "Hauptkonto",
    );
  });

  it("prefers the available balance and ignores malformed ones", () => {
    expect(
      pickBalance([
        { balance_amount: { amount: "100.00", currency: "EUR" }, balance_type: "CLBD" },
        {
          balance_amount: { amount: "87.50", currency: "EUR" },
          balance_type: "ITAV",
          reference_date: "2026-12-15",
        },
        { balance_amount: { amount: "n/a", currency: "EUR" }, balance_type: "XPCD" },
      ]),
    ).toEqual({ amount: 87.5, currency: "EUR", at: "2026-12-15" });
    expect(pickBalance([])).toBeNull();
  });
});
