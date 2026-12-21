import { useCallback, useEffect, useRef, useState } from "react";

import { api, errorMessage, withQuery } from "@/lib/api-client";
import { type AppEvent, onAppEvent } from "@/lib/events";
import { t } from "@/lib/i18n";

/**
 * Responses shared by every island on the page. Islands are separate React
 * roots but one JS module graph, so the sidebar and the mobile header asking
 * for the tracker list at the same moment cost one request.
 */
const cache = new Map<string, { data: unknown; ts: number }>();
const inFlight = new Map<string, Promise<unknown>>();

/** A response younger than this is served without asking again. */
const dedupeMs = 2000;

function load<T>(url: string, force: boolean): Promise<T> {
  const cached = cache.get(url);
  if (!force && cached && Date.now() - cached.ts < dedupeMs)
    return Promise.resolve(cached.data as T);
  const pending = inFlight.get(url);
  if (pending) return pending as Promise<T>;
  const request = api
    .get<T>(url)
    .then((data) => {
      cache.set(url, { data, ts: Date.now() });
      return data;
    })
    .finally(() => inFlight.delete(url));
  inFlight.set(url, request);
  return request;
}

/** Drops cached responses whose URL starts with `prefix`, so the next read refetches. */
export function invalidateApi(prefix = ""): void {
  for (const key of cache.keys()) if (key.startsWith(prefix)) cache.delete(key);
}

export interface UseApiOptions {
  /** Query parameters; null, undefined and "" are left out. */
  params?: Record<string, unknown>;
  /** App events that make this request run again. */
  refreshOn?: readonly AppEvent[];
  /** Refetch every this many ms while the tab is visible. */
  pollMs?: number;
}

export interface UseApiResult<T> {
  data: T | undefined;
  error: string | null;
  /** True until the first response, or after a change of URL. */
  isLoading: boolean;
  /** True while a background refetch runs over data already shown. */
  isRefreshing: boolean;
  refetch: () => Promise<void>;
  /** Replaces the data locally, e.g. after an optimistic update. */
  setData: (update: T | ((previous: T | undefined) => T)) => void;
}

/**
 * GET one of this app's `/api` routes, with loading and error state.
 *
 *   const { data, isLoading, error, refetch } = useApi<Account[]>("/api/accounts", {
 *     refreshOn: ["accounts-changed"],
 *   });
 *
 * `path` null skips the request (e.g. while a required id is unknown). The
 * request runs again whenever the path or the params change.
 */
export function useApi<T>(path: string | null, options: UseApiOptions = {}): UseApiResult<T> {
  const { params, refreshOn, pollMs } = options;
  const url = path ? withQuery(path, params) : null;

  // Starts empty even when the cache has the answer: the server rendered the
  // loading state, and the first client render has to match it. The effect
  // below fills in a cached response straight away.
  const [data, setDataState] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(url));
  const [isRefreshing, setIsRefreshing] = useState(false);

  // The newest URL, so a slow response for an older one is dropped.
  const currentUrl = useRef(url);
  currentUrl.current = url;

  const run = useCallback(
    async (force: boolean) => {
      if (!url) return;
      setIsRefreshing(true);
      try {
        const result = await load<T>(url, force);
        if (currentUrl.current !== url) return;
        setDataState(result);
        setError(null);
      } catch (err) {
        if (currentUrl.current !== url) return;
        setError(errorMessage(err, t("Could not load data")));
      } finally {
        if (currentUrl.current === url) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [url],
  );

  const refetch = useCallback(() => run(true), [run]);

  useEffect(() => {
    if (!url) {
      setIsLoading(false);
      return;
    }
    const cached = cache.get(url);
    setDataState(cached?.data as T | undefined);
    setIsLoading(!cached);
    void run(false);
  }, [url, run]);

  const eventKey = refreshOn?.join(",") ?? "";
  useEffect(() => {
    if (!eventKey) return;
    return onAppEvent(eventKey.split(",") as AppEvent[], () => void run(true));
  }, [eventKey, run]);

  useEffect(() => {
    if (!pollMs) return;
    const poll = () => {
      if (document.visibilityState === "visible") void run(true);
    };
    const interval = setInterval(poll, pollMs);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [pollMs, run]);

  const setData = useCallback(
    (update: T | ((previous: T | undefined) => T)) => {
      setDataState((previous) => {
        const next =
          typeof update === "function"
            ? (update as (previous: T | undefined) => T)(previous)
            : update;
        if (url) cache.set(url, { data: next, ts: Date.now() });
        return next;
      });
    },
    [url],
  );

  return { data, error, isLoading, isRefreshing, refetch, setData };
}
