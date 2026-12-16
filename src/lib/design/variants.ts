/**
 * Class names of the shared components that read the same on both platforms.
 * The web components and the native ones both take their colours from here,
 * so a tone changes everywhere at once. Full class strings, not built ones:
 * Tailwind (web) and Uniwind (native) only see classes written out in source.
 */
import type { AmountKind } from "@/lib/format";

import type { ColorToken } from "./tokens";

export type Tone = "neutral" | "expense" | "income" | "transfer" | "ai" | "brand";

interface ToneClasses {
  /** Background of the tile or chip. */
  surface: string;
  /** Text and icon colour on it. */
  ink: string;
  /** The ink as a token, for native icons, which take a colour value. */
  inkToken: ColorToken;
}

export const tones: Record<Tone, ToneClasses> = {
  neutral: { surface: "bg-muted", ink: "text-foreground", inkToken: "foreground" },
  expense: { surface: "bg-expense-soft", ink: "text-expense", inkToken: "expense" },
  income: { surface: "bg-income-soft", ink: "text-income", inkToken: "income" },
  transfer: { surface: "bg-transfer-soft", ink: "text-transfer", inkToken: "transfer" },
  ai: { surface: "bg-ai-soft", ink: "text-ai", inkToken: "ai" },
  brand: { surface: "bg-brand-soft", ink: "text-brand-ink", inkToken: "brand-ink" },
};

/** An amount's colour by kind. Expenses stay in ink unless tinted. */
export const amountKindText: Record<AmountKind, string> = {
  expense: "",
  income: "text-income",
  transfer: "text-transfer",
  neutral: "",
};

/** The tint for an expense where it should stand out. */
export const expenseTint = "text-expense";
