/**
 * Safe PocketBase filter construction.
 *
 * PocketBase filters are strings, so interpolating a user-supplied value
 * directly is the same class of mistake as string-concatenated SQL. Every
 * filter built from request data must go through `f()`, which binds values as
 * parameters via the SDK's escaping.
 */
import PocketBase from "pocketbase";

/** Filter building needs no connection; this instance is only for `pb.filter`. */
const escaper = new PocketBase("http://localhost");

export type FilterParams = Record<string, string | number | boolean | null | Date>;

/** `f("tracker = {:t}", { t: trackerId })` */
export function f(expression: string, params: FilterParams = {}): string {
  return escaper.filter(expression, params);
}

/** Joins non-empty clauses with AND, wrapping each so precedence is explicit. */
export function and(...clauses: Array<string | null | undefined | false>): string {
  const kept = clauses.filter((c): c is string => Boolean(c) && c !== "");
  if (!kept.length) return "";
  return kept.map((c) => `(${c})`).join(" && ");
}

/** Joins non-empty clauses with OR. */
export function or(...clauses: Array<string | null | undefined | false>): string {
  const kept = clauses.filter((c): c is string => Boolean(c) && c !== "");
  if (!kept.length) return "";
  return kept.map((c) => `(${c})`).join(" || ");
}

/**
 * PocketBase has no `IN`, so a set membership test becomes an OR chain. Filter
 * strings are length-limited, hence `chunkIds` for large sets.
 */
export function inList(field: string, ids: readonly string[]): string {
  if (!ids.length) return "";
  return ids.map((id, i) => f(`${field} = {:v${i}}`, { [`v${i}`]: id })).join(" || ");
}

/** Splits ids into batches small enough for one filter string. */
export function chunkIds<T>(ids: readonly T[], size = 100): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size));
  return out;
}

/**
 * Inclusive range on a date-only text field. ISO `YYYY-MM-DD` strings order
 * correctly under SQLite's string comparison, which is why the schema stores
 * dates as text rather than as PocketBase datetimes.
 */
export function dateRange(field: string, start?: string | null, end?: string | null): string {
  return and(
    start ? f(`${field} >= {:start}`, { start }) : null,
    end ? f(`${field} <= {:end}`, { end }) : null,
  );
}

/**
 * Case-insensitive contains. `%` and `_` are LIKE wildcards that `pb.filter`
 * does not escape, so they are stripped rather than allowed through as
 * accidental (or deliberate) wildcards from a search box.
 */
export function contains(field: string, term: string): string {
  const cleaned = term.replace(/[%_]/g, " ").trim();
  // A term made only of wildcards must not collapse to "no filter", which
  // would silently widen the query to every row.
  if (!cleaned) return NEVER;
  return f(`${field} ~ {:term}`, { term: cleaned });
}

/** A clause that matches no record. */
export const NEVER = 'id = ""';

/** An optional relation is empty string, not null, in PocketBase. */
export function isEmpty(field: string): string {
  return `${field} = ""`;
}

export function isSet(field: string): string {
  return `${field} != ""`;
}
