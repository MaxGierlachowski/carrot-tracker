/**
 * The typed client for this app's own `/api` routes.
 *
 * Every island used to call `fetch` directly and re-implement the same three
 * steps: build the request, decide whether the response was an error, and dig
 * the message out of the body. That was around seventy call sites, each with
 * slightly different error handling, and several that silently ignored a
 * failure. This does it once.
 */
import { t } from "@/lib/i18n";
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

/**
 * Where and how requests go. The web app needs none of it: it calls its own
 * origin and the browser sends the session cookie. The native app passes the
 * server's address and its session headers.
 */
export interface ApiClientOptions {
  /** Prefixed to every path, e.g. `https://tracker.example.com`. Read per request. */
  baseUrl?: () => string;
  /** Extra headers for every request, read per request so they can change. */
  headers?: () => Record<string, string>;
  /** Sees every response before its body is read, e.g. to keep a session. */
  onResponse?: (response: Response) => void;
  /** Defaults to the global `fetch`. */
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  /** Fetch credentials mode. The native app manages its cookies itself. */
  credentials?: RequestCredentials;
}

/** Appends defined query parameters, skipping null, undefined and empty strings. */
export function withQuery(path: string, params: Record<string, unknown> = {}): string {
  // Built by hand: React Native's URLSearchParams does not implement `set`.
  const qs = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");
  return qs ? `${path}?${qs}` : path;
}

export function createApiClient(options: ApiClientOptions = {}) {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    let response: Response;
    try {
      response = await (options.fetch ?? fetch)(`${options.baseUrl?.() ?? ""}${path}`, {
        ...init,
        credentials: options.credentials,
        headers: {
          // FormData sets its own multipart type, boundary included.
          ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}),
          ...options.headers?.(),
          ...(init.headers ?? {}),
        },
      });
    } catch {
      // Offline, or the server went away mid-request.
      throw new ApiError(0, t("Could not reach the server. Check your connection."));
    }
    options.onResponse?.(response);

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
        err?.error ?? t("Request failed ({status})", { status: response.status }),
        err?.code,
      );
    }

    // Most routes wrap their payload in `data`; a few answer with a bare object,
    // and a few add context beside it. Only the first kind is unwrapped.
    return (isPlainEnvelope(body) ? (body as Envelope<T>).data : body) as T;
  }

  const withBody = (method: string) => (body?: unknown) => ({
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return {
    get: <T>(path: string, params?: Record<string, unknown>) =>
      request<T>(withQuery(path, params), { method: "GET" }),
    post: <T>(path: string, body?: unknown) => request<T>(path, withBody("POST")(body)),
    patch: <T>(path: string, body?: unknown) => request<T>(path, withBody("PATCH")(body)),
    put: <T>(path: string, body?: unknown) => request<T>(path, withBody("PUT")(body)),
    delete: <T>(path: string, body?: unknown) => request<T>(path, withBody("DELETE")(body)),
    /** Multipart upload, for the bank-statement import. */
    upload: <T>(path: string, form: FormData) => request<T>(path, { method: "POST", body: form }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

/** The server marks a demo page on <html>; its data then stays in the browser. */
async function browserFetch(url: string, init: RequestInit): Promise<Response> {
  const demoId = typeof document === "undefined" ? null : document.documentElement.dataset.demo;
  if (!demoId) return fetch(url, init);
  const { browserDemoFetch } = await import("@/lib/demo/browser");
  return browserDemoFetch(demoId)(url, init);
}

/** The web app's client: same origin, cookie session. */
export const api = createApiClient({ fetch: browserFetch });

/** The message to show a user for any thrown value. */
export function errorMessage(err: unknown, fallback = t("Something went wrong")): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}
