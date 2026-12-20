/**
 * The initials avatar a merchant without a logo gets, on the web and in the
 * native app.
 */

/** First letter of the first and last word, or the first two of a single word. */
export function merchantInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0]}${words.at(-1)![0]}`.toUpperCase();
}

/**
 * A deterministic background for the initials, from the merchant name.
 *
 * OKLCH at a fixed lightness of 0.5 keeps every hue at least 5:1 against the
 * white initials. HSL at 45-55% lightness did not: yellows and greens came out
 * around 3:1, which failed WCAG AA.
 */
export function merchantColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return `oklch(0.5 0.12 ${Math.abs(hash % 360)})`;
}
