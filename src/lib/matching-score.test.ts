import { describe, expect, test } from "vitest";

import { suggestCategory } from "./matching-score";

describe("suggestCategory", () => {
  test("matches German expense keywords, compounds included", () => {
    expect(suggestCategory("Stadt-Apotheke am Markt", false)).toBe("health");
    expect(suggestCategory("Kartenzahlung Baeckerei Schmidt", false)).toBe("food");
    expect(suggestCategory("Bäckerei Schmidt", false)).toBe("food");
    expect(suggestCategory("Haftpflichtversicherung Beitrag", false)).toBe("bills");
    expect(suggestCategory("Stadtwerke München Strom", false)).toBe("bills");
    expect(suggestCategory("Parkhaus Zentrum", false)).toBe("transport");
    expect(suggestCategory("Freie Tankstelle Meyer", false)).toBe("transport");
    expect(suggestCategory("Kino am Ostbahnhof", false)).toBe("entertainment");
  });

  test("matches English keywords", () => {
    expect(suggestCategory("Uber trip Tuesday", false)).toBeUndefined();
    expect(suggestCategory("Corner Pharmacy", false)).toBe("health");
    expect(suggestCategory("Monthly rent", false)).toBe("bills");
  });

  test("short keywords only match whole words", () => {
    // "gas" and "bar" used to fire on any substring.
    expect(suggestCategory("Barzahlung Gasse 12", false)).toBeUndefined();
    expect(suggestCategory("Cocktail Bar Lux", false)).toBe("food");
  });

  test("matches income keywords only in income mode", () => {
    expect(suggestCategory("ACME PAYROLL", true)).toBe("salary");
    expect(suggestCategory("Gehalt 03/2025 ACME Software GmbH", true)).toBe("salary");
    expect(suggestCategory("Zinsen und Dividenden", true)).toBe("investment");
    expect(suggestCategory("Rückerstattung Bestellung 4711", true)).toBe("refund");
    expect(suggestCategory("Honorar Projekt X", true)).toBe("freelance");
  });

  test("uses a different keyword table per direction", () => {
    expect(suggestCategory("ACME PAYROLL", false)).toBeUndefined();
    expect(suggestCategory("Gehalt Maerz", false)).toBeUndefined();
  });

  test("returns undefined when nothing matches", () => {
    expect(suggestCategory("ZZZ unknown counterparty", false)).toBeUndefined();
    expect(suggestCategory("", false)).toBeUndefined();
  });
});
