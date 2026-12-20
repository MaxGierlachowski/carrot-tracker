import { describe, expect, it } from "vitest";

import { oklchToHex } from "./design/color";
import { merchantColor, merchantInitials } from "./merchantAvatar";

describe("merchantInitials", () => {
  it("takes the first and last word", () => {
    expect(merchantInitials("EDEKA Markt Hofmann")).toBe("EH");
  });

  it("takes two letters of a single word", () => {
    expect(merchantInitials("netflix")).toBe("NE");
  });

  it("falls back to a question mark", () => {
    expect(merchantInitials("  ")).toBe("?");
  });
});

describe("merchantColor", () => {
  it("is stable per name and converts to hex for the native app", () => {
    expect(merchantColor("REWE")).toBe(merchantColor("REWE"));
    expect(oklchToHex(merchantColor("REWE"))).toMatch(/^#[0-9a-f]{6}$/);
  });
});
