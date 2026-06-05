"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Search, Loader2, PlusCircle } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCategories } from "./useCategories";
import type { Category } from "@/lib/category-types";

interface CategorySwitcherProps {
  currentCategory: string;
  transactionType: "expense" | "income";
  transactionId: number;
  onCategoryChanged: (newCategory: string) => void;
  children: React.ReactNode;
}

export default function CategorySwitcher({
  currentCategory,
  transactionType,
  transactionId,
  onCategoryChanged,
  children,
}: CategorySwitcherProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const { categories, isLoading, createCategory } = useCategories(transactionType);

  useEffect(() => {
    if (open) {
      setSearch("");
      setSelectedIndex(0);
      setSaveError(null);
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [open]);

  const filtered = categories.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  const exactMatch = filtered.some(
    (c) => c.name.toLowerCase() === search.toLowerCase()
  );

  const showCreateOption = search.trim() !== "" && !exactMatch;

  useEffect(() => {
    setSelectedIndex(0);
  }, [search]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const totalItems = filtered.length + (showCreateOption ? 1 : 0);

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, totalItems - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (showCreateOption && selectedIndex === filtered.length) {
          handleCreateNew();
        } else if (filtered[selectedIndex]) {
          handleSelect(filtered[selectedIndex]);
        }
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    },
    [filtered, selectedIndex, showCreateOption],
  );

  useEffect(() => {
    if (!open || !listRef.current) return;
    const items = listRef.current.querySelectorAll('[data-category-item]');
    if (items[selectedIndex]) {
      items[selectedIndex].scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex, open]);

  const handleSelect = async (category: Category) => {
    if (category.name === currentCategory) {
      setOpen(false);
      return;
    }

    setIsSaving(true);
    setSaveError(null);

    try {
      const response = await fetch(`/api/transactions/${transactionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: category.name }),
      });

      const result = await response.json();

      if (!response.ok) {
        setSaveError(result.error || "Failed to update category");
        return;
      }

      onCategoryChanged(category.name);
      setOpen(false);
    } catch {
      setSaveError("Network error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateNew = async () => {
    if (!search.trim()) return;

    setIsSaving(true);
    setSaveError(null);

    try {
      const newCategory = await createCategory(search.trim(), transactionType);

      const response = await fetch(`/api/transactions/${transactionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: newCategory.name }),
      });

      const result = await response.json();

      if (!response.ok) {
        setSaveError(result.error || "Failed to update category");
        return;
      }

      onCategoryChanged(newCategory.name);
      setOpen(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to create category");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        className="w-[260px] p-0"
        align="start"
        onKeyDown={handleKeyDown}
      >
        <div className="p-2 border-b">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              placeholder="Search categories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-8 text-sm"
              disabled={isSaving}
            />
          </div>
        </div>

        {saveError && (
          <div className="px-3 py-2 text-xs text-destructive border-b bg-destructive/5">
            {saveError}
          </div>
        )}

        <div ref={listRef} className="max-h-[240px] overflow-y-auto py-1">
          {isLoading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 && !showCreateOption ? (
            <div className="px-3 py-6 text-center text-sm text-muted-foreground">
              No categories found
            </div>
          ) : (
            <>
              {filtered.map((category, idx) => (
                <button
                  key={category.id}
                  data-category-item
                  className={cn(
                    "w-full flex items-center gap-2 px-3 py-1.5 text-sm text-left transition-colors",
                    idx === selectedIndex
                      ? "bg-accent text-accent-foreground"
                      : "hover:bg-accent/50",
                    category.name === currentCategory && "font-semibold",
                  )}
                  onClick={() => handleSelect(category)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  disabled={isSaving}
                >
                  <span>{category.emoji}</span>
                  <span className="flex-1 capitalize">
                    {category.name}
                    {category.name === currentCategory && " (current)"}
                  </span>
                </button>
              ))}
              {showCreateOption && (
                <button
                  data-category-item
                  className={cn(
                    "w-full flex items-center gap-2 px-3 py-1.5 text-sm text-left transition-colors border-t",
                    selectedIndex === filtered.length
                      ? "bg-accent text-accent-foreground"
                      : "hover:bg-accent/50 text-primary",
                  )}
                  onClick={handleCreateNew}
                  onMouseEnter={() => setSelectedIndex(filtered.length)}
                  disabled={isSaving}
                >
                  <PlusCircle className="h-4 w-4" />
                  <span className="flex-1">Create "{search.trim()}"</span>
                  {isSaving && <Loader2 className="h-3 w-3 animate-spin" />}
                </button>
              )}
            </>
          )}
        </div>

        <div className="border-t px-2 py-1 text-[10px] text-muted-foreground flex gap-3">
          <span><kbd className="px-1 rounded border text-[10px]">↑↓</kbd> Navigate</span>
          <span><kbd className="px-1 rounded border text-[10px]">↵</kbd> Select</span>
          <span><kbd className="px-1 rounded border text-[10px]">Esc</kbd> Close</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}
