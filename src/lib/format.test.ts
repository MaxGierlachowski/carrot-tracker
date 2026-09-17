import { describe, expect, it } from "vitest";

import { formatDate, formatDateTime, parseApiDate, parseDateString } from "@/lib/format";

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
    expect(formatDate("2026-03-05")).toBe("5. März 2026");
    expect(formatDate("2026-03-05", "long")).toBe("5. März 2026");
    expect(formatDate("2026-09-12")).toBe("12. Sept. 2026");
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
    expect(formatDate(new Date(2026, 2, 5))).toBe("5. März 2026");
  });

  it("renders nothing for an absent or unparseable value", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate(undefined)).toBe("");
    expect(formatDate("")).toBe("");
    expect(formatDate("not a date")).toBe("");
  });
});

describe("formatDateTime", () => {
  it("accepts a PocketBase timestamp", () => {
    expect(formatDateTime("2026-09-12 10:00:00.000Z")).not.toBe("");
  });

  it("renders nothing for an unparseable value", () => {
    expect(formatDateTime("nope")).toBe("");
  });
});
