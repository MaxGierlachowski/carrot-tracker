/**
 * Cell-level parsing for bank exports: dates in the usual European, ISO and
 * US forms, and amounts in either decimal convention. Pure and shared by the
 * CSV parser and its tests.
 */
import { isIsoDate, isoFromParts } from "../dates";

/** How a column writes its dates: day first, month first, or year first. */
export type DateOrder = "dmy" | "mdy" | "ymd";

/** The decimal separator a column uses. */
export type DecimalMark = "," | ".";

const NUMERIC_DATE = /^(\d{1,4})[./-](\d{1,2})[./-](\d{2,4})$/;

/** Two-digit years: 00-69 are 2000s, 70-99 the 1900s. */
const fullYear = (y: number, digits: number) => (digits > 2 ? y : y < 70 ? 2000 + y : 1900 + y);

function dateParts(value: string): { a: string; b: string; c: string; sep: string } | null {
  // ISO timestamps and "15.01.2026 10:32" both carry a time we do not need.
  const head = value.trim().split(/[\sT]/)[0] ?? "";
  const m = NUMERIC_DATE.exec(head);
  if (!m) return null;
  const sep = head.match(/[./-]/)?.[0] ?? "";
  return { a: m[1]!, b: m[2]!, c: m[3]!, sep };
}

/**
 * Decides the date order of a whole column. A dot always means day first
 * (`15.01.2026`), a four-digit first part year first. Slashes and dashes are
 * ambiguous one value at a time, so every value is scanned: a first part over
 * 12 proves day first, a second part over 12 month first. A column that never
 * decides falls back to `fallback`.
 */
export function detectDateOrder(values: readonly string[], fallback: DateOrder): DateOrder {
  let dayFirst = false;
  let monthFirst = false;
  for (const value of values) {
    const p = dateParts(value);
    if (!p) continue;
    if (p.a.length === 4) return "ymd";
    if (p.sep === ".") return "dmy";
    if (Number(p.a) > 12) dayFirst = true;
    if (Number(p.b) > 12) monthFirst = true;
  }
  if (dayFirst && !monthFirst) return "dmy";
  if (monthFirst && !dayFirst) return "mdy";
  return fallback;
}

/** `YYYY-MM-DD`, or null when the value is not a real date in that order. */
export function parseDate(value: string, order: DateOrder): string | null {
  const p = dateParts(value);
  if (!p) return null;
  if (p.a.length === 4) return isoFromParts(Number(p.a), Number(p.b), Number(p.c));
  if (p.c.length !== 2 && p.c.length !== 4) return null;
  const year = fullYear(Number(p.c), p.c.length);
  const [day, month] = order === "mdy" ? [Number(p.b), Number(p.a)] : [Number(p.a), Number(p.b)];
  return isoFromParts(year, month, day);
}

export function looksLikeDate(value: string): boolean {
  const p = dateParts(value);
  if (!p) return false;
  if (p.a.length === 4) return isIsoDate(`${p.a}-${p.b.padStart(2, "0")}-${p.c.padStart(2, "0")}`);
  return Number(p.a) <= 31 && Number(p.b) <= 31;
}

/**
 * Which decimal mark a column uses, from the values that settle it: a mark
 * followed by exactly one or two digits at the end, or both marks in one value
 * (the later one is the decimal). Ties and silence fall back to `fallback`.
 */
export function detectDecimalMark(values: readonly string[], fallback: DecimalMark): DecimalMark {
  let comma = 0;
  let dot = 0;
  for (const raw of values) {
    const v = raw.replace(/[^\d.,]/g, "");
    const lastComma = v.lastIndexOf(",");
    const lastDot = v.lastIndexOf(".");
    if (lastComma >= 0 && lastDot >= 0) {
      if (lastComma > lastDot) comma++;
      else dot++;
    } else if (/,\d{1,2}$/.test(v)) comma++;
    else if (/\.\d{1,2}$/.test(v)) dot++;
  }
  if (comma === dot) return fallback;
  return comma > dot ? "," : ".";
}

/**
 * A signed amount: `1.234,56`, `-1.234,56`, `1,234.56`, `+12,50`, `12,50-`,
 * `(12.50)`, `€ -3,20`, `12.50 EUR`. Null when nothing numeric is left.
 */
export function parseAmount(value: string, decimal: DecimalMark = "."): number | null {
  let v = value.trim();
  if (!v) return null;

  let negative = false;
  if (/^\(.*\)$/.test(v)) {
    negative = true;
    v = v.slice(1, -1);
  }
  // Currency codes and symbols, spaces (including no-break spaces) and the
  // apostrophe some exports group thousands with.
  v = v.replace(/[A-Za-z€$£\s\u00a0\u202f']/g, "");
  if (v.endsWith("-")) {
    negative = !negative;
    v = v.slice(0, -1);
  } else if (v.endsWith("+")) {
    v = v.slice(0, -1);
  }
  if (v.startsWith("-")) {
    negative = !negative;
    v = v.slice(1);
  } else if (v.startsWith("+")) {
    v = v.slice(1);
  }

  // A value carrying both marks settles it for itself: the later one is the
  // decimal, whatever the column mostly uses.
  if (v.includes(",") && v.includes("."))
    decimal = v.lastIndexOf(",") > v.lastIndexOf(".") ? "," : ".";
  const thousands = decimal === "," ? "." : ",";
  const normalized = v.split(thousands).join("").replace(decimal, ".");
  if (!/^\d+(\.\d+)?$/.test(normalized) && !/^\.\d+$/.test(normalized)) return null;
  const n = Number(normalized);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n * 100) / 100;
  return negative ? -rounded : rounded;
}
