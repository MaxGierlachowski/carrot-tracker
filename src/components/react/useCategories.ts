"use client";

import { useState, useEffect, useCallback } from "react";
import type { Category } from "@/lib/category-types";

let cache: { data: Category[]; key: string; ts: number } | null = null;
const CACHE_TTL = 60000;

export function useCategories(type?: "expense" | "income") {
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cacheKey = type ?? "all";

  const fetchCategories = useCallback(async () => {
    if (cache && cache.key === cacheKey && Date.now() - cache.ts < CACHE_TTL) {
      setCategories(cache.data);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (type) params.set("type", type);
      const response = await fetch(`/api/categories?${params.toString()}`);
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Failed to fetch categories");
        return;
      }

      const data = (result.data ?? []) as Category[];
      cache = { data, key: cacheKey, ts: Date.now() };
      setCategories(data);
    } catch {
      setError("Network error loading categories");
    } finally {
      setIsLoading(false);
    }
  }, [cacheKey, type]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const createCategory = useCallback(
    async (name: string, categoryType: "expense" | "income", emoji?: string) => {
      const response = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, type: categoryType, emoji }),
      });

      const result = await response.json();

      if (!response.ok && response.status !== 200) {
        throw new Error(result.error || "Failed to create category");
      }

      cache = null;
      await fetchCategories();
      return result.data as Category;
    },
    [fetchCategories],
  );

  const invalidate = useCallback(() => {
    cache = null;
    fetchCategories();
  }, [fetchCategories]);

  return { categories, isLoading, error, createCategory, invalidate, refetch: fetchCategories };
}
