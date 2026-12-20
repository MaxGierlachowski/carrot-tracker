/**
 * Renders the design tokens as the CSS each app reads. `npm run tokens`
 * writes the results; `tokens.test.ts` checks the written files are current.
 */
import { oklchToHex } from "./color";
import { type ColorToken, type Palette, palettes, radius, radiusScale } from "./tokens";

const header = "/* Generated from src/lib/design/tokens.ts by `npm run tokens`. Do not edit. */\n";

const REF = /^var\(--([a-z0-9-]+)\)$/;

/** A token's colour with references followed, as hex. */
export function resolveHex(palette: Palette, token: ColorToken): string {
  const value = palette[token];
  const ref = REF.exec(value);
  return ref ? resolveHex(palette, ref[1] as ColorToken) : oklchToHex(value);
}

function entries(palette: Palette) {
  return Object.entries(palette) as [ColorToken, string][];
}

/** `src/styles/tokens.css`: light in `:root`, what dark changes in `.dark`. */
export function renderWebCss(): string {
  const { light, dark } = palettes;
  const rootVars = entries(light).map(([name, value]) => `  --${name}: ${value};`);
  const darkVars = entries(dark)
    .filter(([name, value]) => light[name] !== value)
    .map(([name, value]) => `  --${name}: ${value};`);
  return [
    header,
    ":root {",
    "  color-scheme: light;",
    `  --radius: ${radius / 16}rem;`,
    ...rootVars,
    "}",
    "",
    ".dark {",
    "  color-scheme: dark;",
    ...darkVars,
    "}",
    "",
  ].join("\n");
}

/** `app/src/theme.css`: the Uniwind theme, every colour in hex per variant. */
export function renderNativeCss(): string {
  const variant = (name: "light" | "dark") => {
    const palette = palettes[name];
    const vars = entries(palette).map(
      ([token]) => `      --color-${token}: ${resolveHex(palette, token)};`,
    );
    return [`    @variant ${name} {`, ...vars, "    }"];
  };
  const radii = Object.entries(radiusScale).map(
    ([step, offset]) => `  --radius-${step}: ${radius + offset}px;`,
  );
  return [
    header,
    "@layer theme {",
    "  :root {",
    ...variant("light"),
    "",
    ...variant("dark"),
    "  }",
    "}",
    "",
    "@theme {",
    ...radii,
    "}",
    "",
  ].join("\n");
}

/** Hex colours per theme, for native code that needs a value (icons, status bar). */
export function hexPalette(name: "light" | "dark"): Record<ColorToken, string> {
  const palette = palettes[name];
  return Object.fromEntries(
    entries(palette).map(([token]) => [token, resolveHex(palette, token)]),
  ) as Record<ColorToken, string>;
}
