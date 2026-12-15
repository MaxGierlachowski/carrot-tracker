import { describe, expect, it } from "vitest";

import { shiftDays, syncWindowStart } from "./window";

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
});
