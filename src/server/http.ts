/**
 * The API-route kernel: JSON responses, typed errors, and one error-mapping
 * wrapper. Replaces the hand-built `new Response(JSON.stringify(...))` blocks
 * that were repeated in every route.
 */
import type { APIContext, APIRoute } from "astro";
import { type output, ZodError, type ZodType } from "zod";

import { t } from "@/lib/i18n";

import { isNotFound, isPbError, isRuleDenial, isUniqueViolation } from "./db/errors";

const JSON_HEADERS = { "Content-Type": "application/json" } as const;

export function json<T>(data: T, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

/** An error answer. The message is translated here, so routes throw it in English. */
export function fail(status: number, message: string, code?: string): Response {
  return new Response(JSON.stringify({ error: t(message), code }), {
    status,
    headers: JSON_HEADERS,
  });
}

/** An error with an intended HTTP status. Anything else is a 500. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const unauthorized = (m = "Unauthorized") => new HttpError(401, m);
export const forbidden = (m = "Access denied") => new HttpError(403, m);
export const notFound = (m = "Not found") => new HttpError(404, m);
export const badRequest = (m: string, code?: string) => new HttpError(400, m, code);
export const conflict = (m: string, code?: string) => new HttpError(409, m, code);

/**
 * The value, or a 404. Pairs with the repositories' `getInTracker` lookups,
 * which answer `null` for a record in another tracker exactly as for one that
 * does not exist, so ids stay unenumerable.
 */
export function found<T>(value: T | null | undefined, message = "Not found"): T {
  if (value === null || value === undefined) throw notFound(message);
  return value;
}

/**
 * Parses and validates a JSON request body, or throws a 400.
 *
 * Typed off the schema's *output*, so a schema that coerces or defaults hands
 * back the resolved value rather than the raw request shape.
 */
export async function readBody<S extends ZodType>(request: Request, schema: S): Promise<output<S>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw badRequest("Invalid JSON body");
  }
  return parse(schema, raw);
}

/** Validates already-extracted input (query params, path params), or throws. */
export function parse<S extends ZodType>(schema: S, value: unknown): output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const first = result.error.issues[0];
  const where = first?.path.length ? `${first.path.join(".")}: ` : "";
  throw badRequest(`${where}${t(first?.message ?? "Invalid input")}`, "validation_failed");
}

/**
 * Wraps a route handler so every failure becomes a predictable JSON response.
 *
 * Errors raised deliberately keep their status. PocketBase errors are mapped by
 * shape: a missing record is a 404, a unique-index collision is a 409, and a
 * rule denial is a 403 -- a route should never leak a raw PocketBase payload,
 * since it can name collections and fields. Anything else is logged server-side
 * and answered with a bare 500.
 */
export function handle(fn: (ctx: APIContext) => Promise<Response>): APIRoute {
  return async (ctx) => {
    try {
      return await fn(ctx);
    } catch (err) {
      if (err instanceof HttpError) {
        return fail(err.status, err.message, err.code);
      }
      if (err instanceof ZodError) {
        const first = err.issues[0];
        return fail(400, first?.message ?? "Invalid input", "validation_failed");
      }
      if (isNotFound(err)) {
        return fail(404, "Not found");
      }
      if (isUniqueViolation(err)) {
        return fail(409, "That record already exists", "duplicate");
      }
      if (isRuleDenial(err)) {
        return fail(403, "Access denied");
      }

      const route = `${ctx.request.method} ${new URL(ctx.request.url).pathname}`;
      if (isPbError(err)) {
        console.error(
          `[api] ${route} PocketBase ${err.status}:`,
          err.response?.data ?? err.message,
        );
      } else {
        console.error(`[api] ${route}`, err);
      }
      return fail(500, "Something went wrong");
    }
  };
}
