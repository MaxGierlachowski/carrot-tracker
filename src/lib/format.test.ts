import { describe, expect, it } from "vitest";

import {
  formatCurrency,
  formatDate,
  formatDateLabel,
  formatDateTime,
  formatSignedCurrency,
  MINUS,
  parseApiDate,
  parseDateString,
} from "@/lib/format";

// Intl puts a narrow no-break space between number and symbol.
const nbsp = "\u00a0";

describe("formatCurrency", () => {
  it("formats euros in German style", () => {
    expect(formatCurrency(1234.5)).toBe(`1.234,50${nbsp}€`);
    expect(formatCurrency(1234.5, { decimals: false })).toBe(`1.235${nbsp}€`);
  });

  it("writes a negative amount with the true minus sign", () => {
    expect(MINUS).toBe("\u2212");
    expect(formatCurrency(-5)).toBe(`${MINUS}5,00${nbsp}€`);
    expect(formatCurrency(-5)).not.toContain("-");
  });

  it("treats a non-finite value as zero", () => {
    expect(formatCurrency(Number.NaN)).toBe(`0,00${nbsp}€`);
  });
});

describe("formatSignedCurrency", () => {
  it("signs by kind, whatever the stored sign", () => {
    expect(formatSignedCurrency(42.9, "expense")).toBe(`${MINUS}42,90${nbsp}€`);
    expect(formatSignedCurrency(-42.9, "expense")).toBe(`${MINUS}42,90${nbsp}€`);
    expect(formatSignedCurrency(3950, "income")).toBe(`+3.950,00${nbsp}€`);
    expect(formatSignedCurrency(600, "transfer")).toBe(`600,00${nbsp}€`);
  });

  it("signs a neutral amount by its value", () => {
    expect(formatSignedCurrency(2107.63, "neutral")).toBe(`+2.107,63${nbsp}€`);
    expect(formatSignedCurrency(-10, "neutral")).toBe(`${MINUS}10,00${nbsp}€`);
    expect(formatSignedCurrency(0, "neutral")).toBe(`0,00${nbsp}€`);
  });

  it("leaves zero unsigned", () => {
    expect(formatSignedCurrency(0, "expense")).toBe(`0,00${nbsp}€`);
  });
});

describe("parseApiDate", () => {
  it("reads a date-only string as local midnight", () => {
    const date = parseApiDate("2026-03-05");
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(2);
    expect(date.getDate()).toBe(5);
    expect(date.getHours()).toBe(0);
    expect(date).toEqual(parseDateString("2026-03-05"));
  });

  it("reads a PocketBase timestamp, which uses a space instead of T", () => {
    expect(parseApiDate("2026-09-12 10:00:00.000Z").toISOString()).toBe("2026-09-12T10:00:00.000Z");
  });

  it("reads a plain ISO timestamp", () => {
    expect(parseApiDate("2026-09-12T10:00:00.000Z").toISOString()).toBe("2026-09-12T10:00:00.000Z");
  });

  it("yields an invalid date for nonsense", () => {
    expect(Number.isNaN(parseApiDate("not a date").getTime())).toBe(true);
  });
});

describe("formatDate", () => {
  it("formats a date-only string without shifting the day", () => {
    // The naive `new Date("2026-03-05")` parses as UTC and renders 4 March for
    // anyone west of Greenwich, so this must stay local-midnight parsing.
    expect(formatDate("2026-03-05")).toBe("5 Mar 2026");
    expect(formatDate("2026-03-05", "long")).toBe("5 March 2026");
    // English like the UI copy, and "Sep" like every other label, not en-GB's "Sept".
    expect(formatDate("2026-09-12")).toBe("12 Sep 2026");
    expect(formatDate("2026-12-14")).toBe("14 Dec 2026");
  });

  it("formats a PocketBase timestamp instead of returning an empty string", () => {
    const formatted = formatDate("2026-09-12 10:00:00.000Z");
    expect(formatted).not.toBe("");
    // Compared against the Date path so the assertion holds in any timezone.
    expect(formatted).toBe(formatDate(new Date(Date.UTC(2026, 8, 12, 10))));
  });

  it("formats an ISO timestamp", () => {
    expect(formatDate("2026-09-12T10:00:00.000Z")).toBe(
      formatDate(new Date(Date.UTC(2026, 8, 12, 10))),
    );
  });

  it("accepts a Date", () => {
    expect(formatDate(new Date(2026, 2, 5))).toBe("5 Mar 2026");
  });

  it("renders nothing for an absent or unparseable value", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate(undefined)).toBe("");
    expect(formatDate("")).toBe("");
    expect(formatDate("not a date")).toBe("");
  });
});

describe("formatDateLabel", () => {
  it("labels a day and a month in English", () => {
    expect(formatDateLabel("2026-12-14", "days")).toBe("14 Dec");
    expect(formatDateLabel("2026-09", "months")).toBe("Sep 2026");
  });
});

describe("formatDateTime", () => {
  it("accepts a PocketBase timestamp", () => {
    expect(formatDateTime("2026-09-12 10:00:00.000Z")).not.toBe("");
  });

  it("renders the date in English with a 24-hour time", () => {
    expect(formatDateTime("2026-12-14T09:05:00")).toBe("14 Dec 2026, 09:05");
  });

  it("renders nothing for an unparseable value", () => {
    expect(formatDateTime("nope")).toBe("");
  });
});
