/**
 * Amount fields take German input ("1.234,50", "42,90 €") as well as a plain
 * "42.90", so a decimal comma never silently turns into a whole number.
 */

/** The typed amount as a number, or NaN when it is not one. */
export function parseAmountInput(value: string): number {
  let text = value.replace(/[\s€]/g, "");
  if (text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(text)) return Number.NaN;
  return Number(text);
}

/** `42.9` -> `42,90`, for prefilling an amount field. */
export function toAmountInput(amount: number): string {
  return amount.toFixed(2).replace(".", ",");
}
