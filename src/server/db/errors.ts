/**
 * PocketBase error shapes.
 *
 * Kept apart from the client factory because these are pure predicates with no
 * configuration: repositories import them, and repositories must be importable
 * (and unit-testable) without a configured PocketBase connection.
 */
import { ClientResponseError } from "pocketbase";

export function isPbError(err: unknown): err is ClientResponseError {
  return err instanceof ClientResponseError;
}

export function isNotFound(err: unknown): boolean {
  return isPbError(err) && err.status === 404;
}

export function isUnauthorized(err: unknown): boolean {
  return isPbError(err) && (err.status === 401 || err.status === 403);
}

/**
 * True when the write failed because it collided with a unique index.
 *
 * PocketBase reports this as a 400 whose body names each column of the index
 * with code `validation_not_unique`, so it is how the code detects "another
 * request created this merchant first" and "this recurring occurrence already
 * exists" -- the two places that previously relied on Postgres error 23505.
 * Pass `field` to require the collision be on that specific column.
 */
export function isUniqueViolation(err: unknown, field?: string): boolean {
  if (!isPbError(err) || err.status !== 400) return false;
  return fieldErrorMaps(err).some((data) =>
    field
      ? data[field]?.code === "validation_not_unique"
      : Object.values(data).some((v) => v?.code === "validation_not_unique"),
  );
}

type FieldErrors = Record<string, { code?: string } | undefined>;

/**
 * Every per-field error map inside a PocketBase error.
 *
 * A single write puts them at `response.data`. The batch endpoint instead
 * returns one envelope per sub-request, nesting the real error at
 * `response.data.requests.<i>.response.data`, so a duplicate inside a batch
 * would otherwise look like an unrecognised failure.
 */
function fieldErrorMaps(err: ClientResponseError): FieldErrors[] {
  const root = err.response?.data as Record<string, unknown> | undefined;
  if (!root) return [];

  const requests = root.requests as Record<string, unknown> | undefined;
  if (!requests || typeof requests !== "object") return [root as FieldErrors];

  const nested: FieldErrors[] = [];
  for (const entry of Object.values(requests)) {
    const data = (entry as { response?: { data?: FieldErrors } } | undefined)?.response?.data;
    if (data) nested.push(data);
  }
  return nested.length ? nested : [root as FieldErrors];
}

/**
 * A rule denial on create arrives as a 400 with an empty error body, which is
 * otherwise indistinguishable from a validation failure by status alone.
 */
export function isRuleDenial(err: unknown): boolean {
  if (!isPbError(err)) return false;
  if (err.status === 403) return true;
  if (err.status !== 400) return false;
  const data = err.response?.data as Record<string, unknown> | undefined;
  return !data || Object.keys(data).length === 0;
}

/**
 * Resolves to `null` when the record does not exist (or the caller's rules
 * hide it, which PocketBase also answers with a 404), and rethrows anything
 * else. Lookups used to catch every error, so an outage or a malformed filter
 * looked exactly like "not found" and surfaced as a misleading 404.
 */
export async function orNull<T>(lookup: Promise<T>): Promise<T | null> {
  try {
    return await lookup;
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}
