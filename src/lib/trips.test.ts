import { describe, expect, it } from "vitest";

import { formatTripDates, formatTripSpan, tripDates, tripLength, tripPhase } from "@/lib/trips";

const berlin = { startDate: "2026-12-12", endDate: "2026-12-15" };

describe("trips", () => {
  it("places a trip relative to today", () => {
    expect(tripPhase(berlin, "2026-12-11")).toBe("upcoming");
    expect(tripPhase(berlin, "2026-12-12")).toBe("current");
    expect(tripPhase(berlin, "2026-12-15")).toBe("current");
    expect(tripPhase(berlin, "2026-12-16")).toBe("past");
    expect(tripPhase({ startDate: null, endDate: null }, "2026-12-16")).toBe("undated");
  });

  it("counts both ends", () => {
    expect(tripLength(berlin)).toBe(4);
    expect(tripLength({ startDate: "2026-12-12", endDate: null })).toBe(1);
  });

  it("writes the dates compactly", () => {
    expect(formatTripSpan(berlin)).toBe("12 to 15 Dec 2026 · 4 days");
    expect(formatTripDates({ startDate: "2026-07-30", endDate: "2026-08-02" })).toBe(
      "30 Jul to 2 Aug 2026",
    );
    expect(formatTripDates({ startDate: "2026-12-28", endDate: "2027-01-03" })).toBe(
      "28 Dec 2026 to 3 Jan 2027",
    );
    expect(formatTripSpan({ startDate: null, endDate: null })).toBe("No dates yet");
  });

  it("lists the days of a short trip", () => {
    expect(tripDates(berlin)).toEqual(["2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15"]);
    expect(tripDates({ startDate: "2026-01-01", endDate: "2026-03-01" })).toBeNull();
  });
});
