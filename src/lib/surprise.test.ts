import { describe, expect, it } from "vitest";

import { isHiddenFrom, nextChristmas } from "./surprise";

describe("surprises", () => {
  const today = "2027-12-20";

  it("hides from others until the reveal day", () => {
    expect(isHiddenFrom("2027-12-25", "max", "diana", today)).toBe(true);
    expect(isHiddenFrom("2027-12-25", "max", "diana", "2027-12-25")).toBe(false);
  });

  it("never hides from the owner, the server or a plain booking", () => {
    expect(isHiddenFrom("2027-12-25", "max", "max", today)).toBe(false);
    expect(isHiddenFrom("2027-12-25", "max", null, today)).toBe(false);
    expect(isHiddenFrom(null, "max", "diana", today)).toBe(false);
  });

  it("defaults to the next Christmas Day", () => {
    expect(nextChristmas("2027-03-01")).toBe("2027-12-25");
    expect(nextChristmas("2027-12-25")).toBe("2028-12-25");
  });
});
