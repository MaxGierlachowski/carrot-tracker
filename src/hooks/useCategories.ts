import { useCallback, useEffect, useState } from "react";

import { api, errorMessage } from "@/lib/api-client";
import type { Category } from "@/lib/category-types";
import { t } from "@/lib/i18n";

type CacheKey = "expense" | "income" | "all";

const CACHE_TTL = 60000;

/**
 * One cache entry per key.
 *
 * There used to be a single shared slot holding one key at a time. The filter
 * bar mounts an `expense` hook and an `income` hook, and every transaction row
 * mounts another `expense` one, so the two keys evicted each other on every
 * render pass and nothing was ever served from cache -- one dashboard load
 * counted 173 `/api` requests, ~25 of them the same category list.
 */
const cache = new Map<CacheKey, { data: Category[]; ts: number }>();

/**
 * Requests that have not resolved yet, so the dozen components that mount at
 * once share one round trip instead of each firing their own before the first
 * response lands and fills the cache.
 */
const inFlight = new Map<CacheKey, Promise<Category[]>>();

function readFresh(key: CacheKey): Category[] | null {
  const entry = cache.get(key);
  if (!entry || Date.now() - entry.ts >= CACHE_TTL) return null;
  return entry.data;
}

function loadCategories(key: CacheKey): Promise<Category[]> {
  const fresh = readFresh(key);
  if (fresh) return Promise.resolve(fresh);

  const pending = inFlight.get(key);
  if (pending) return pending;

  const request = api
    .get<Category[]>("/api/categories", key === "all" ? undefined : { type: key })
    .then((data) => {
      const list = data ?? [];
      cache.set(key, { data: list, ts: Date.now() });
      return list;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, request);
  return request;
}

export function useCategories(type?: "expense" | "income") {
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cacheKey: CacheKey = type ?? "all";

  const fetchCategories = useCallback(async () => {
    // Serve a warm entry without a loading render, so mounting a row's category
    // switcher does not flash a spinner for a list we already have.
    const fresh = readFresh(cacheKey);
    if (fresh) {
      setCategories(fresh);
      setError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      setCategories(await loadCategories(cacheKey));
    } catch (err) {
      setError(errorMessage(err, t("Failed to fetch categories")));
    } finally {
      setIsLoading(false);
    }
  }, [cacheKey]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const createCategory = useCallback(
    async (name: string, categoryType: "expense" | "income", emoji?: string) => {
      const created = await api.post<Category>("/api/categories", {
        name,
        type: categoryType,
        emoji,
      });

      // A new category belongs both to its own type's list and to the combined
      // one, so both have to go. The other type is untouched.
      cache.delete(categoryType);
      cache.delete("all");

      await fetchCategories();
      return created;
    },
    [fetchCategories],
  );

  const invalidate = useCallback(() => {
    cache.clear();
    fetchCategories();
  }, [fetchCategories]);

  return { categories, isLoading, error, createCategory, invalidate, refetch: fetchCategories };
}
