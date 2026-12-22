import { afterEach, describe, expect, it } from "vitest";

import { bankNote, fillNote, foreignNote, limitedNote } from "@/lib/bankNotes";
import { formatDate, formatPercent } from "@/lib/format";

import { matchLanguage, msg, parseAcceptLanguage, setLanguageSource, t, tn } from "./index";

const speak = (language: string | undefined) => setLanguageSource(() => language);

afterEach(() => speak(undefined));

describe("the language", () => {
  it("is the first supported one the browser or device asks for", () => {
    expect(matchLanguage(["fr-FR", "de-AT", "en-US"])).toBe("de");
    expect(parseAcceptLanguage("de-DE,de;q=0.9,en;q=0.8")).toBe("de");
    expect(parseAcceptLanguage("en-GB,de;q=0.5")).toBe("en");
  });

  it("is English when none is supported or known", () => {
    expect(matchLanguage(["fr", "it"])).toBe("en");
    expect(parseAcceptLanguage(null)).toBe("en");
    speak("fr");
    expect(t("Save changes")).toBe("Save changes");
  });
});

describe("t", () => {
  it("translates and fills in the values", () => {
    expect(t("Delete {name}?", { name: "Giro" })).toBe("Delete Giro?");
    speak("de");
    expect(t("Delete {name}?", { name: "Giro" })).toBe("Giro löschen?");
    expect(t(msg("Cancel"))).toBe("Abbrechen");
  });

  it("leaves a text without a translation as it is", () => {
    speak("de");
    expect(t("REWE Markt")).toBe("REWE Markt");
  });

  it("picks singular or plural", () => {
    speak("de");
    expect(tn("{count} booking", "{count} bookings", 1)).toBe("1 Buchung");
    expect(tn("{count} booking", "{count} bookings", 0)).toBe("0 Buchungen");
  });
});

describe("German formats", () => {
  it("writes dates and percentages the German way", () => {
    speak("de");
    expect(formatDate("2026-03-05", "long")).toBe("5. März 2026");
    expect(formatPercent(0.87)).toBe("87\u00a0%");
  });
});

describe("bankNote", () => {
  const stored = [
    fillNote(limitedNote, { name: "Giro (N26)", start: "2026-02-01", wanted: "2026-01-01" }),
    fillNote(foreignNote, { count: 3 }),
  ].join("\n");

  it("shows what a background sync stored in the reader's language", () => {
    expect(bankNote(stored)).toContain("3 booking(s) in another currency were skipped");
    speak("de");
    expect(bankNote(stored)).toBe(
      "Giro (N26): Die Bank hat nur Buchungen ab 2026-02-01 geliefert, nicht ab 2026-01-01. " +
        "3 Buchung(en) in einer anderen Währung wurden übersprungen",
    );
  });

  it("keeps a bank's own words", () => {
    speak("de");
    expect(bankNote("ASPSP_ERROR: try later")).toBe("ASPSP_ERROR: try later");
  });
});
