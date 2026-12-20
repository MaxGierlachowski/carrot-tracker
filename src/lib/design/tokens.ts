/**
 * The design tokens, shared by the web app and the native app.
 *
 * This is the one place a colour is defined. `npm run tokens` writes it into
 * `src/styles/tokens.css` (CSS variables for the web) and `app/src/theme.css`
 * (the native app's Uniwind theme, in hex); a test fails when either file is
 * out of date. Change a colour here, never in the generated files.
 *
 * Values are OKLCH as the web uses them. `var(--name)` points at another token
 * of the same theme.
 */

export type ColorToken =
  | "background"
  | "foreground"
  | "card"
  | "card-foreground"
  | "popover"
  | "popover-foreground"
  | "primary"
  | "primary-foreground"
  | "secondary"
  | "secondary-foreground"
  | "muted"
  | "muted-foreground"
  | "accent"
  | "accent-foreground"
  | "destructive"
  | "destructive-solid"
  | "border"
  | "input"
  | "ring"
  | "chart-1"
  | "chart-2"
  | "chart-3"
  | "chart-4"
  | "chart-5"
  | "sidebar"
  | "sidebar-foreground"
  | "sidebar-primary"
  | "sidebar-primary-foreground"
  | "sidebar-accent"
  | "sidebar-accent-foreground"
  | "sidebar-border"
  | "sidebar-ring"
  | "brand"
  | "brand-soft"
  | "brand-ink"
  | "expense"
  | "income"
  | "transfer"
  | "warning"
  | "ai"
  | "expense-soft"
  | "income-soft"
  | "transfer-soft"
  | "ai-soft"
  | "warning-surface";

export type ThemeName = "light" | "dark";
export type Palette = Record<ColorToken, string>;

const light: Palette = {
  background: "oklch(0.985 0.002 75)",
  foreground: "oklch(0.2 0.006 106.423)",
  card: "oklch(1 0 0)",
  "card-foreground": "oklch(0.2 0.006 106.423)",
  popover: "oklch(1 0 0)",
  "popover-foreground": "oklch(0.2 0.006 106.423)",
  primary: "oklch(0.21 0.006 56)",
  "primary-foreground": "oklch(0.985 0.002 75)",
  secondary: "oklch(0.96 0.006 106.423)",
  "secondary-foreground": "oklch(0.2 0.006 106.423)",
  muted: "oklch(0.96 0.006 106.423)",
  "muted-foreground": "oklch(0.44 0.008 56)",
  accent: "oklch(0.96 0.006 106.423)",
  "accent-foreground": "oklch(0.2 0.006 106.423)",
  destructive: "oklch(0.505 0.213 27.5)",
  // Fill behind white text (destructive buttons). AA in both themes.
  "destructive-solid": "oklch(0.505 0.213 27.5)",
  border: "oklch(0.9 0.004 56)",
  input: "oklch(0.64 0.006 56)",
  ring: "oklch(0.6 0.19 42)",
  "chart-1": "oklch(0.66 0.19 42)",
  "chart-2": "oklch(0.58 0.1 185)",
  "chart-3": "oklch(0.52 0.14 260)",
  "chart-4": "oklch(0.76 0.15 85)",
  "chart-5": "oklch(0.55 0.16 340)",
  sidebar: "oklch(0.965 0.003 75)",
  "sidebar-foreground": "var(--foreground)",
  "sidebar-primary": "var(--primary)",
  "sidebar-primary-foreground": "var(--primary-foreground)",
  "sidebar-accent": "oklch(0.96 0.006 106.423)",
  "sidebar-accent-foreground": "oklch(0.2 0.006 106.423)",
  "sidebar-border": "var(--border)",
  "sidebar-ring": "var(--ring)",
  brand: "oklch(0.66 0.19 42)",
  "brand-soft": "oklch(0.955 0.035 60)",
  "brand-ink": "oklch(0.48 0.14 40)",
  expense: "oklch(0.505 0.213 27.5)",
  income: "oklch(0.527 0.154 150)",
  transfer: "oklch(0.488 0.217 264)",
  warning: "oklch(0.555 0.163 49)",
  ai: "oklch(0.496 0.24 302)",
  "expense-soft": "oklch(0.965 0.02 25)",
  "income-soft": "oklch(0.965 0.03 150)",
  "transfer-soft": "oklch(0.965 0.02 260)",
  "ai-soft": "oklch(0.965 0.02 305)",
  "warning-surface": "oklch(0.987 0.022 95.277)",
};

const dark: Palette = {
  ...light,
  background: "oklch(0.16 0.004 56)",
  foreground: "oklch(0.98 0 0)",
  card: "oklch(0.2 0.006 106.423)",
  "card-foreground": "oklch(0.98 0 0)",
  popover: "oklch(0.2 0.006 106.423)",
  "popover-foreground": "oklch(0.98 0 0)",
  primary: "oklch(0.97 0.003 56)",
  "primary-foreground": "oklch(0.21 0.006 56)",
  secondary: "oklch(0.25 0.006 106.423)",
  "secondary-foreground": "oklch(0.98 0 0)",
  muted: "oklch(0.25 0.006 106.423)",
  "muted-foreground": "oklch(0.72 0.008 56)",
  accent: "oklch(0.25 0.006 106.423)",
  "accent-foreground": "oklch(0.98 0 0)",
  destructive: "oklch(0.76 0.15 22)",
  // The light red that reads as text on dark is far too light behind white.
  "destructive-solid": "oklch(0.5 0.19 27)",
  border: "oklch(0.3 0.006 56)",
  input: "oklch(0.52 0.006 56)",
  ring: "oklch(0.76 0.15 52)",
  "chart-1": "oklch(0.74 0.16 50)",
  "chart-2": "oklch(0.72 0.11 185)",
  "chart-3": "oklch(0.7 0.13 260)",
  "chart-4": "oklch(0.82 0.14 85)",
  "chart-5": "oklch(0.72 0.14 340)",
  sidebar: "oklch(0.13 0.004 56)",
  "sidebar-accent": "oklch(0.25 0.006 106.423)",
  "sidebar-accent-foreground": "oklch(0.98 0 0)",
  brand: "oklch(0.74 0.16 50)",
  "brand-soft": "oklch(0.29 0.06 45)",
  "brand-ink": "oklch(0.86 0.09 60)",
  expense: "oklch(0.76 0.15 22)",
  income: "oklch(0.8 0.17 152)",
  transfer: "oklch(0.79 0.12 254)",
  warning: "oklch(0.84 0.16 84)",
  ai: "oklch(0.8 0.13 305)",
  "expense-soft": "oklch(0.27 0.06 25)",
  "income-soft": "oklch(0.27 0.05 150)",
  "transfer-soft": "oklch(0.27 0.05 260)",
  "ai-soft": "oklch(0.27 0.06 305)",
  "warning-surface": "oklch(0.279 0.077 45.635)",
};

export const palettes: Record<ThemeName, Palette> = { light, dark };

/** The base corner radius in px (0.5rem). The scale steps around it. */
export const radius = 8;

/** Radius steps, as offsets from `radius`, matching Tailwind's names. */
export const radiusScale = { sm: -4, md: -2, lg: 0, xl: 4, "2xl": 8, "3xl": 12, "4xl": 16 };

/** Browser and status bar colour behind the app, per theme. */
export const themeColors = { light: "#fbfaf9", dark: "#0f0d0c" } as const;
