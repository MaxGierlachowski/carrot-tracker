import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { oklchToHex } from "./color";
import { hexPalette, renderNativeCss, renderWebCss } from "./css";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

describe("design tokens", () => {
  it("are written to the web stylesheet (run npm run tokens)", () => {
    expect(read("src/styles/tokens.css")).toBe(renderWebCss());
  });

  it("are written to the native theme (run npm run tokens)", () => {
    expect(read("app/src/theme.css")).toBe(renderNativeCss());
  });

  it("resolve references to the token they point at", () => {
    const dark = hexPalette("dark");
    expect(dark["sidebar-foreground"]).toBe(dark.foreground);
  });
});

describe("oklchToHex", () => {
  it("converts the ends of the lightness scale", () => {
    expect(oklchToHex("oklch(1 0 0)")).toBe("#ffffff");
    expect(oklchToHex("oklch(0 0 0)")).toBe("#000000");
  });

  it("matches a reference conversion", () => {
    // oklch(0.627955 0.257683 29.2339) is sRGB red.
    expect(oklchToHex("oklch(0.627955 0.257683 29.2339)")).toBe("#ff0000");
  });

  it("rejects anything else", () => {
    expect(() => oklchToHex("#fff")).toThrow();
  });
});
