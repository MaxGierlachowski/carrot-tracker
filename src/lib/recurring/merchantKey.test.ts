import { describe, expect, test } from "vitest";

import { keySimilarity, merchantKey } from "./merchantKey";

describe("merchantKey", () => {
  test.each([
    ["Netflix", "netflix"],
    ["NETFLIX INTERNATIONAL B.V.", "netflix"],
    ["PayPal Europe S.a.r.l. et Cie S.C.A 1043920203/NETFLIX", "netflix"],
    ["PayPal Europe S.a.r.l. et Cie S.C.A", "paypal"],
    ["SEPA-Lastschrift Vodafone GmbH Kd-Nr 1234 Rg 2026-11", "vodafone"],
    ["Kartenzahlung REWE SAGT DANKE 4711", "rewe sagt danke"],
    ["Miete Wohnung Dauerauftrag", "miete wohnung"],
    ["Spotify AB", "spotify"],
    ["APPLE.COM/BILL", "apple"],
    ["Wiener Städtische Versicherung AG", "wiener staedtische versicherung"],
    ["Gehalt Muster GmbH 11/2026", "gehalt muster"],
  ])("%s -> %s", (description, key) => {
    expect(merchantKey(description)).toBe(key);
  });

  test("is empty for pure reference noise", () => {
    expect(merchantKey("SEPA-Lastschrift 12345 Rg 2026-11")).toBe("");
  });
});

describe("keySimilarity", () => {
  test("identical keys", () => expect(keySimilarity("netflix", "netflix")).toBe(1));
  test("one key inside the other", () =>
    expect(keySimilarity("netflix", "netflix tv")).toBeCloseTo(0.9));
  test("shared leading word", () =>
    expect(keySimilarity("apple music", "apple icloud")).toBeCloseTo(0.8));
  test("unrelated payees", () => expect(keySimilarity("netflix", "spotify")).toBe(0));
  test("empty keys never match", () => expect(keySimilarity("", "netflix")).toBe(0));
});
