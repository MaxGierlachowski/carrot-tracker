/**
 * The typed client for this app's own `/api` routes.
 *
 * Every island used to call `fetch` directly and re-implement the same three
 * steps: build the request, decide whether the response was an error, and dig
 * the message out of the body. That was around seventy call sites, each with
 * slightly different error handling, and several that silently ignored a
 * failure. This does it once.
 */
import type { ApiErrorBody } from "@/shared/types";

/** A non-2xx response from an API route. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** True when the session has expired or was never established. */
  get isUnauthorized(): boolean {
    return this.status === 401;
  }
}

/** Routes answer `{ data }` on success and `{ error, code }` on failure. */
interface Envelope<T> {
  data?: T;
}

/**
 * True when the body is nothing but a `{ data }` wrapper.
 *
 * Only then is it safe to hand the caller the inner value. Several routes put
 * context beside the payload -- pagination on the transaction list, the active
 * tracker on the tracker list -- and unwrapping those would return the inner
 * array and silently discard the rest. That failure is invisible: the request
 * succeeds, and the component reads `undefined` from a field that is simply
 * gone.
 */
function isPlainEnvelope(body: unknown): boolean {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const keys = Object.keys(body as Record<string, unknown>);
  return keys.length === 1 && keys[0] === "data";
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        // FormData sets its own multipart type, boundary included.
        ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    // Offline, or the server went away mid-request.
    throw new ApiError(0, "Could not reach the server. Check your connection.");
  }

  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    const err = body as ApiErrorBody | null;
    throw new ApiError(
      response.status,
      err?.error ?? `Request failed (${response.status})`,
      err?.code,
    );
  }

  // Most routes wrap their payload in `data`; a few answer with a bare object,
  // and a few add context beside it. Only the first kind is unwrapped.
  return (isPlainEnvelope(body) ? (body as Envelope<T>).data : body) as T;
}

/** Appends defined query parameters, skipping null and undefined. */
export function withQuery(path: string, params: Record<string, unknown> = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

export const api = {
  get: <T>(path: string, params?: Record<string, unknown>) =>
    request<T>(withQuery(path, params), { method: "GET" }),

  post: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),

  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "PATCH",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),

  put: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "PUT",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),

  delete: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "DELETE",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),

  /** Multipart upload, for the bank-statement import. */
  upload: <T>(path: string, form: FormData) => request<T>(path, { method: "POST", body: form }),
};

/** The message to show a user for any thrown value. */
export function errorMessage(err: unknown, fallback = "Something went wrong"): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}
