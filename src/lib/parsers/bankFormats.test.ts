/**
 * Real-world bank export layouts, one fixture per bank, read as raw bytes so
 * encoding detection is part of what is tested.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

import { parseCSV, parseCSVText } from "./csvParser";
import { decodeBytes } from "./decode";
import { detectDateOrder, detectDecimalMark, parseAmount, parseDate } from "./values";

const fixture = (name: string) => {
  const bytes = readFileSync(join(import.meta.dirname, "__fixtures__", name));
  return new File([bytes], name, { type: "text/csv" });
};

const simple = (doc: Awaited<ReturnType<typeof parseCSV>>) =>
  doc.transactions.map((t) => [t.date, t.description, t.amount]);

describe("German and Austrian bank exports", () => {
  test("Sparkasse CSV-CAMT: Windows-1252, DD.MM.YY, 1.234,56", async () => {
    const doc = await parseCSV(fixture("sparkasse-camt.csv"));
    expect(doc.encoding).toBe("windows-1252");
    expect(doc.delimiter).toBe(";");
    expect(doc.errors).toEqual([]);
    expect(doc.detectedMapping).toMatchObject({
      dateColumn: "Buchungstag",
      amountColumn: "Betrag",
      descriptionColumn: "Verwendungszweck",
      counterpartyColumn: "Beguenstigter/Zahlungspflichtiger",
      currencyColumn: "Waehrung",
    });
    expect(simple(doc)).toEqual([
      ["2026-01-02", "Hausverwaltung Größe GmbH", -1234.56],
      ["2026-01-05", "Arbeitgeber AG", 3479.71],
      ["2026-01-07", "REWE", -23.4],
    ]);
    expect(doc.transactions[0]?.remittance).toBe("Miete Januar Wohnung Müllerstraße");
  });

  test("ING: BOM, preamble above the header, repeated Währung column", async () => {
    const doc = await parseCSV(fixture("ing-preamble.csv"));
    expect(doc.encoding).toBe("utf-8");
    expect(doc.rawHeaders?.[0]).toBe("Buchung");
    expect(doc.rawHeaders).toContain("Währung (2)");
    expect(doc.detectedMapping).toMatchObject({
      dateColumn: "Buchung",
      amountColumn: "Betrag",
      counterpartyColumn: "Auftraggeber/Empfänger",
    });
    expect(simple(doc)).toEqual([
      ["2026-01-14", "Netflix International B.V.", -12.99],
      ["2026-01-12", "Max Mustermann", 500],
      ["2026-01-10", "Amazon EU S.a.r.l.", -1049],
    ]);
  });

  test("George (Erste/Sparkasse AT): falls back to Buchungs-Info without a partner", async () => {
    const doc = await parseCSV(fixture("george.csv"));
    expect(doc.errors).toEqual([]);
    expect(doc.detectedMapping).toMatchObject({
      dateColumn: "Buchungsdatum",
      amountColumn: "Betrag",
      descriptionColumn: "Buchungs-Info",
      counterpartyColumn: "Partnername",
    });
    expect(simple(doc)).toEqual([
      ["2025-12-20", "Wiener Linien GmbH & Co KG", -365],
      ["2025-12-22", "POS 54,20 EUR SPAR DANKT 5110 WIEN", -54.2],
      ["2025-12-23", "Arbeitgeber GmbH", 2850],
    ]);
  });

  test("separate Soll and Haben columns, tab-delimited Latin-1", async () => {
    const doc = await parseCSV(fixture("soll-haben.tsv"));
    expect(doc.delimiter).toBe("\t");
    expect(doc.encoding).toBe("windows-1252");
    expect(doc.detectedMapping).toMatchObject({ debitColumn: "Soll", creditColumn: "Haben" });
    expect(simple(doc)).toEqual([
      ["2026-02-03", "Stadtwerke München", -85],
      ["2026-02-04", "Finanzamt", 1204.17],
      // A minus inside the Soll column does not flip it into income.
      ["2026-02-05", "Bäckerei Öztürk", -3.2],
    ]);
  });

  test("an unsigned amount with an S/H indicator column", () => {
    const doc = parseCSVText(
      [
        "Buchungstag;Text;Umsatz;Soll/Haben",
        "01.03.2026;Miete;800,00;S",
        "02.03.2026;Lohn;2.000,00;H",
      ].join("\n"),
    );
    expect(doc.detectedMapping?.indicatorColumn).toBe("Soll/Haben");
    expect(doc.transactions.map((t) => t.amount)).toEqual([-800, 2000]);
  });
});

describe("N26", () => {
  test("current English export", async () => {
    const doc = await parseCSV(fixture("n26.csv"));
    expect(doc.delimiter).toBe(",");
    expect(doc.detectedMapping).toMatchObject({
      dateColumn: "Booking Date",
      amountColumn: "Amount (EUR)",
      descriptionColumn: "Payment Reference",
      counterpartyColumn: "Partner Name",
    });
    expect(simple(doc)).toEqual([
      ["2026-01-03", "Spotify AB", -10.99],
      ["2026-01-04", "Café Central Wien", -8.4],
      ["2026-01-05", "John Smith", 650],
      // The EUR amount, not the original GBP one.
      ["2026-01-06", "Starbucks London", -5.83],
    ]);
  });

  test("legacy German export", async () => {
    const doc = await parseCSV(fixture("n26-legacy-de.csv"));
    expect(doc.detectedMapping).toMatchObject({
      dateColumn: "Datum",
      amountColumn: "Betrag (EUR)",
      counterpartyColumn: "Empfänger",
    });
    expect(simple(doc)).toEqual([
      ["2025-11-02", "BILLA DANKT", -17.35],
      ["2025-11-03", "Lisa Müller", 45],
    ]);
  });
});

describe("ambiguous slash dates are decided by the whole column", () => {
  test("a day over 12 anywhere means day first", async () => {
    const doc = await parseCSV(fixture("slash-dmy.csv"));
    expect(doc.transactions.map((t) => t.date)).toEqual(["2026-02-01", "2026-02-03", "2026-02-25"]);
    expect(doc.transactions[2]?.amount).toBe(2450);
  });

  test("a month position over 12 means month first", async () => {
    const doc = await parseCSV(fixture("slash-mdy.csv"));
    expect(doc.transactions.map((t) => t.date)).toEqual(["2026-01-02", "2026-02-03", "2026-12-25"]);
    expect(doc.transactions[2]?.amount).toBe(3100);
  });

  test("an explicit dateFormat wins when nothing decides", () => {
    const text = "Date,Description,Amount\n01/02/2026,Some shop,-1.00\n";
    expect(parseCSVText(text, { dateFormat: "DD/MM/YYYY" }).transactions[0]?.date).toBe(
      "2026-02-01",
    );
    expect(parseCSVText(text, { dateFormat: "MM/DD/YYYY" }).transactions[0]?.date).toBe(
      "2026-01-02",
    );
  });
});

describe("values", () => {
  test.each([
    ["1.234,56", ",", 1234.56],
    ["-1.234,56", ",", -1234.56],
    ["1,234.56", ".", 1234.56],
    ["+12,50", ",", 12.5],
    ["12,50-", ",", -12.5],
    ["(12.50)", ".", -12.5],
    ["€ -3,20", ",", -3.2],
    ["12.50 EUR", ".", 12.5],
    ["1 234,56", ",", 1234.56],
    // A value with both marks decides for itself.
    ["1.234,56", ".", 1234.56],
  ] as const)("parseAmount(%s, %s) = %d", (value, mark, expected) => {
    expect(parseAmount(value, mark)).toBe(expected);
  });

  test("parseAmount rejects text", () => {
    expect(parseAmount("", ",")).toBeNull();
    expect(parseAmount("n/a", ",")).toBeNull();
    expect(parseAmount("12,3,4.5.6", ".")).toBeNull();
  });

  test("dates", () => {
    expect(parseDate("15.01.2026", "dmy")).toBe("2026-01-15");
    expect(parseDate("15.01.26", "dmy")).toBe("2026-01-15");
    expect(parseDate("2026-01-15T10:00:00Z", "dmy")).toBe("2026-01-15");
    expect(parseDate("31.02.2026", "dmy")).toBeNull();
    expect(detectDateOrder(["01.02.2026"], "mdy")).toBe("dmy");
    expect(detectDateOrder(["01/02/2026"], "mdy")).toBe("mdy");
    expect(detectDecimalMark(["1.234", "5,00"], ".")).toBe(",");
  });

  test("decodeBytes strips BOMs and falls back to Windows-1252", () => {
    expect(decodeBytes(new Uint8Array([0xef, 0xbb, 0xbf, 0x41])).text).toBe("A");
    expect(decodeBytes(new Uint8Array([0x4d, 0xfc, 0x6c, 0x6c, 0x65, 0x72]))).toEqual({
      text: "Müller",
      encoding: "windows-1252",
    });
    expect(decodeBytes(new Uint8Array([0xff, 0xfe, 0x41, 0x00])).text).toBe("A");
  });
});
