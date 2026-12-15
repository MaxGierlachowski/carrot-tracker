import { describe, expect, it } from "vitest";

import { shiftDays, syncWindowStart, widensHistory } from "./window";

describe("bank sync window", () => {
  it("shifts across month and year ends", () => {
    expect(shiftDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftDays("2026-12-28", 7)).toBe("2027-01-04");
  });

  it("starts a first sync 30 days back when no start date was chosen", () => {
    expect(syncWindowStart(null, null, "2026-12-15")).toBe("2026-11-15");
  });

  it("starts a first sync at the chosen date", () => {
    expect(syncWindowStart("2026-12-01", null, "2026-12-15")).toBe("2026-12-01");
  });

  it("resumes a week before the last booking, but never before the chosen start", () => {
    expect(syncWindowStart("2026-01-01", "2026-12-10", "2026-12-15")).toBe("2026-12-03");
    expect(syncWindowStart("2026-12-08", "2026-12-10", "2026-12-15")).toBe("2026-12-08");
  });

  it("starts over when the start date moves back past what was read", () => {
    expect(widensHistory("2026-11-15", "2010-01-01", "2026-12-10")).toBe(true);
    // No start date chosen before: the first sync only went 30 days back.
    expect(widensHistory(null, "2010-01-01", "2026-12-10")).toBe(true);
    expect(widensHistory("2026-11-15", "2026-12-01", "2026-12-10")).toBe(false);
    expect(widensHistory("2026-11-15", null, "2026-12-10")).toBe(false);
    expect(widensHistory("2026-11-15", undefined, "2026-12-10")).toBe(false);
    // Never synced: the first sync starts at the new date anyway.
    expect(widensHistory("2026-11-15", "2010-01-01", null)).toBe(false);
  });
});
