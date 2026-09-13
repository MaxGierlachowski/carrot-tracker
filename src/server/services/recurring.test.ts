import { describe, expect, it } from "vitest";

import { defaultWindow } from "./recurring";

/**
 * The dashboard's default view carries no date filter. Materialization used to
 * be skipped entirely in that case, so a series the user had just created
 * produced no rows until they happened to pick a range.
 */
describe("defaultWindow", () => {
  it("ends on the last day of the current month", () => {
    expect(defaultWindow(new Date("2026-09-13T10:00:00Z")).end).toBe("2026-09-30");
  });

  it("covers a month that ends on the 31st", () => {
    expect(defaultWindow(new Date("2026-12-01T00:00:00Z")).end).toBe("2026-12-31");
  });

  it("covers February in a leap year", () => {
    expect(defaultWindow(new Date("2028-02-05T00:00:00Z")).end).toBe("2028-02-29");
  });

  it("starts twelve months back, so an old series cannot create years of rows", () => {
    expect(defaultWindow(new Date("2026-09-13T10:00:00Z")).start).toBe("2025-09-01");
  });

  it("crosses the year boundary going back", () => {
    const { start, end } = defaultWindow(new Date("2026-01-20T00:00:00Z"));
    expect(start).toBe("2025-01-01");
    expect(end).toBe("2026-01-31");
  });
});
