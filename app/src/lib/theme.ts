/**
 * Colour values for the places a className cannot reach: icon colours, the
 * status bar, navigation chrome. The same tokens as the CSS, resolved to hex.
 */
import { useUniwind } from "uniwind";

import { hexPalette } from "@/lib/design/css";
import type { ColorToken } from "@/lib/design/tokens";

const palettes = { light: hexPalette("light"), dark: hexPalette("dark") };

export type Colors = Record<ColorToken, string>;

export function useColors(): Colors {
  const { theme } = useUniwind();
  return palettes[theme === "dark" ? "dark" : "light"];
}

export function useIsDark(): boolean {
  return useUniwind().theme === "dark";
}
