import { describe, expect, test } from "vitest";

import { findBrand, foldText } from "./merchantBrands";
import { identifyMerchant, keySimilarity, merchantKey, trigramSimilarity } from "./merchantKey";

describe("identifyMerchant: curated brands behind bank noise", () => {
  test.each([
    ["Kartenzahlung REWE Markt GmbH Berlin 4711", "rewe", "REWE", "rewe.de"],
    ["REWE SAGT DANKE 0815", "rewe", "REWE", "rewe.de"],
    ["SEPA-Lastschrift Vodafone GmbH Kd-Nr 1234", "vodafone", "Vodafone", "vodafone.de"],
    ["CRV*LIDL SAGT DANKE", "lidl", "Lidl", "lidl.de"],
    ["Bezahlung Karte MC/000001234 BILLA DANKT 1100 WIEN", "billa", "Billa", "billa.at"],
    ["POS 12,34 AT K1 17.03. 14:32 SPAR DANKT 5432", "spar", "Spar", "spar.at"],
    ["AMZN Mktp DE*AB12CD34E", "amazon", "Amazon", "amazon.de"],
    ["Amazon.de*2X4Y6Z8", "amazon", "Amazon", "amazon.de"],
    ["APPLE.COM/BILL ITUNES.COM", "apple", "Apple", "apple.com"],
    ["DB Vertrieb GmbH Frankfurt", "deutsche bahn", "Deutsche Bahn", "bahn.de"],
    ["ÖBB Personenverkehr AG", "oebb", "ÖBB", "oebb.at"],
    ["Wiener Linien GmbH & Co KG 1100 Wien", "wiener linien", "Wiener Linien", "wienerlinien.at"],
    ["dm-drogerie markt GmbH & Co. KG Karlsruhe", "dm", "dm", "dm.de"],
    ["EDEKA Center Mueller sagt Danke 12345", "edeka", "EDEKA", "edeka.de"],
    ["Lieferando.de Amsterdam", "lieferando", "Lieferando", "lieferando.de"],
    [
      "Rundfunk ARD, ZDF, DRadio Beitragsservice",
      "rundfunkbeitrag",
      "Rundfunkbeitrag",
      "rundfunkbeitrag.de",
    ],
    ["O2 Germany GmbH & Co. OHG", "o2", "O2", "o2online.de"],
    ["1&1 Telecom GmbH", "1&1", "1&1", "1und1.de"],
    ["A1 Telekom Austria AG", "a1", "A1", "a1.net"],
    ["Shell 1234 Hamburg", "shell", "Shell", "shell.de"],
    ["Kartenzahlung Apple Pay HOFER DANKT 4020 Linz", "hofer", "Hofer", "hofer.at"],
  ])("%s", (description, key, name, domain) => {
    const m = identifyMerchant(description);
    expect(m.key).toBe(key);
    expect(m.name).toBe(name);
    expect(m.domain).toBe(domain);
  });

  test("the longest alias wins", () => {
    expect(merchantKey("Uber Eats Help.Uber.com")).toBe("uber eats");
    expect(merchantKey("UBER *TRIP")).toBe("uber");
    expect(merchantKey("AMAZON PRIME VIDEO")).toBe("amazon prime");
  });

  test("anchored aliases only match at the start", () => {
    expect(merchantKey("DM Drogerie Markt")).toBe("dm");
    expect(merchantKey("Hausverwaltung Netto Immobilien")).not.toBe("netto");
    expect(merchantKey("NETTO Marken-Discount 4711")).toBe("netto");
  });

  test("token boundaries stop brand names inside other words", () => {
    expect(merchantKey("Sparkasse Musterstadt")).not.toBe("spar");
    expect(merchantKey("Seashell Seafood Bar")).not.toBe("shell");
  });
});

describe("identifyMerchant: payment processors", () => {
  test("PayPal with the merchant after a slash", () => {
    const m = identifyMerchant("PayPal Europe S.a.r.l. et Cie S.C.A 1043987654321/NETFLIX");
    expect(m).toMatchObject({ key: "netflix", name: "Netflix", processor: "PayPal" });
  });

  test("PayPal remittance with 'Ihr Einkauf bei'", () => {
    const m = identifyMerchant("PP.8317.PP . Spotify AB, Ihr Einkauf bei Spotify AB");
    expect(m).toMatchObject({ key: "spotify", processor: "PayPal" });
  });

  test("star-prefixed processors", () => {
    expect(identifyMerchant("PAYPAL *STEAM GAMES 4029357733 LU")).toMatchObject({
      key: "steam",
      processor: "PayPal",
    });
    expect(identifyMerchant("SumUp *Baeckerei Mueller Wien")).toMatchObject({
      key: "baeckerei mueller",
      processor: "SumUp",
    });
    expect(identifyMerchant("Zettle_*Cafe Kaffeebohne")).toMatchObject({
      key: "cafe kaffeebohne",
      processor: "Zettle",
    });
    expect(identifyMerchant("GOOGLE *YouTube Premium")).toMatchObject({ key: "youtube" });
  });

  test("Klarna in front of a shop", () => {
    expect(identifyMerchant("Klarna Bank AB Ihre Zahlung an Zalando SE")).toMatchObject({
      key: "zalando",
      processor: "Klarna",
    });
  });

  test("a bare PayPal booking falls back to PayPal itself", () => {
    expect(merchantKey("PayPal Europe S.a.r.l. et Cie S.C.A 1043987654321")).toBe("paypal");
  });

  test("wallet phrases are removed", () => {
    expect(merchantKey("Kartenzahlung Apple Pay Zur Goldenen Gans Muenchen")).toBe(
      "zur goldenen gans",
    );
  });
});

describe("identifyMerchant: unknown merchants", () => {
  test("strips booking words, references, legal forms and trailing cities", () => {
    expect(merchantKey("Kartenzahlung Cafe Einstein Stammhaus Berlin 4711")).toBe(
      "cafe einstein stammhaus",
    );
    expect(merchantKey("Lastschrift Hausverwaltung Schmidt GmbH Mandatsref MR-2024-001")).toBe(
      "hausverwaltung schmidt",
    );
    expect(merchantKey("Pizzeria Da Mario")).toBe("pizzeria da mario");
  });

  test("IBAN, BIC and the remittance prose go", () => {
    expect(
      merchantKey(
        "SEPA Überweisung an Hans Meier IBAN DE89370400440532013000 BIC COBADEFFXXX Verwendungszweck Miete Maerz",
      ),
    ).toBe("hans meier");
  });

  test("variants of one merchant share a key", () => {
    const a = merchantKey("Kartenzahlung Backhaus Kraus GmbH Muenchen 0815 21.03.2025");
    const b = merchantKey("Backhaus Kraus 4711 Muenchen");
    expect(a).toBe("backhaus kraus");
    expect(b).toBe(a);
  });

  test("keeps at most three tokens and title-cases the name", () => {
    const m = identifyMerchant("Galerie Am Markt Kunst Und Kaffee");
    expect(m.key.split(" ")).toHaveLength(3);
    expect(m.name).toBe("Galerie Am Markt");
  });

  test("nothing usable gives an empty key", () => {
    expect(merchantKey("12.03.2025 4711 0815")).toBe("");
    expect(merchantKey("")).toBe("");
  });
});

describe("foldText and findBrand", () => {
  test("folds umlauts and punctuation", () => {
    expect(foldText("Müller Drogerie-Markt, Köln")).toBe("mueller drogerie markt koeln");
    expect(foldText("H&M")).toBe("h&m");
  });

  test("findBrand works on folded text", () => {
    expect(findBrand("mueller drogerie")?.name).toBe("Müller");
    expect(findBrand("random words")).toBeNull();
  });
});

describe("trigramSimilarity", () => {
  test("is 1 for equal text and 0 for empty", () => {
    expect(trigramSimilarity("rewe", "REWE")).toBe(1);
    expect(trigramSimilarity("", "rewe")).toBe(0);
  });

  test("ranks close spellings above unrelated ones", () => {
    const near = trigramSimilarity("baeckerei mueller", "baeckerei muller");
    const far = trigramSimilarity("baeckerei mueller", "vodafone");
    expect(near).toBeGreaterThan(0.5);
    expect(far).toBeLessThan(0.1);
  });
});

// Cases recurring matching relies on: every variant of a payee must give the
// same key, and pure reference noise must give none.
describe("merchantKey: recurring payees", () => {
  test.each([
    ["Netflix", "netflix"],
    ["NETFLIX INTERNATIONAL B.V.", "netflix"],
    ["PayPal Europe S.a.r.l. et Cie S.C.A 1043920203/NETFLIX", "netflix"],
    ["PayPal Europe S.a.r.l. et Cie S.C.A", "paypal"],
    ["SEPA-Lastschrift Vodafone GmbH Kd-Nr 1234 Rg 2026-11", "vodafone"],
    ["Kartenzahlung REWE SAGT DANKE 4711", "rewe"],
    ["Miete Wohnung Dauerauftrag", "miete wohnung"],
    ["Spotify AB", "spotify"],
    ["APPLE.COM/BILL", "apple"],
    ["Wiener Städtische Versicherung AG", "wiener staedtische"],
    ["Gehalt Muster GmbH 11/2026", "gehalt muster"],
    ["Fitnessstudio Muster Einzug", "fitnessstudio muster"],
    ["SEPA-Lastschrift Fitnessstudio Muster Kd 4711", "fitnessstudio muster"],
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
  test("run-together spellings", () =>
    expect(keySimilarity("vodafone", "vodafonede")).toBeCloseTo(0.6));
  test("unrelated payees", () => expect(keySimilarity("netflix", "spotify")).toBe(0));
  test("empty keys never match", () => expect(keySimilarity("", "netflix")).toBe(0));
});
