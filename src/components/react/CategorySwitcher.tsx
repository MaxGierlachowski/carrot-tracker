import { Loader2, PlusCircle, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCategories } from "@/hooks/useCategories";
import { api, errorMessage } from "@/lib/api-client";
import { getCategoryLabel } from "@/lib/categories";
import type { Category } from "@/lib/category-types";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface CategorySwitcherProps {
  currentCategory: string;
  transactionType: "expense" | "income";
  transactionId: string;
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

  const filtered = categories.filter((c) => c.name.toLowerCase().includes(search.toLowerCase()));

  const exactMatch = filtered.some((c) => c.name.toLowerCase() === search.toLowerCase());

  const showCreateOption = search.trim() !== "" && !exactMatch;

  useEffect(() => {
    setSelectedIndex(0);
  }, [search]);

  // A plain handler: it reads the latest list and handlers on every render, so
  // memoizing it would only invite stale closures.
  const handleKeyDown = (e: React.KeyboardEvent) => {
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
  };

  useEffect(() => {
    if (!open || !listRef.current) return;
    const items = listRef.current.querySelectorAll("[data-category-item]");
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
      await api.patch(`/api/transactions/${transactionId}`, { category: category.name });
      onCategoryChanged(category.name);
      setOpen(false);
    } catch (err) {
      setSaveError(errorMessage(err, t("Failed to update category")));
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
      await api.patch(`/api/transactions/${transactionId}`, { category: newCategory.name });
      onCategoryChanged(newCategory.name);
      setOpen(false);
    } catch (err) {
      setSaveError(errorMessage(err, t("Failed to create category")));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-[260px] p-0" align="start" onKeyDown={handleKeyDown}>
        <div className="border-b p-2">
          <div className="relative">
            <Search className="absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              placeholder={t("Search categories...")}
              aria-label={t("Search categories")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 text-sm"
              disabled={isSaving}
            />
          </div>
        </div>

        {saveError && (
          <div className="border-b bg-destructive/5 px-3 py-2 text-xs text-destructive">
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
              {t("No categories found")}
            </div>
          ) : (
            <>
              {filtered.map((category, idx) => (
                <button
                  key={category.id}
                  data-category-item
                  className={cn(
                    "flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm transition-colors",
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
                  <span className="flex-1">
                    {getCategoryLabel(category.name)}
                    {category.name === currentCategory && " (current)"}
                  </span>
                </button>
              ))}
              {showCreateOption && (
                <button
                  data-category-item
                  className={cn(
                    "flex w-full items-center gap-2 border-t px-3 py-1.5 text-left text-sm transition-colors",
                    selectedIndex === filtered.length
                      ? "bg-accent text-accent-foreground"
                      : "text-primary hover:bg-accent/50",
                  )}
                  onClick={handleCreateNew}
                  onMouseEnter={() => setSelectedIndex(filtered.length)}
                  disabled={isSaving}
                >
                  <PlusCircle className="h-4 w-4" />
                  <span className="flex-1">
                    {t("Create “{search}”", { search: search.trim() })}
                  </span>
                  {isSaving && <Loader2 className="h-3 w-3 animate-spin" />}
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex gap-3 border-t px-2 py-1 text-xs text-muted-foreground">
          <span>
            <kbd className="rounded border px-1 font-mono">↑↓</kbd> {t("Navigate")}
          </span>
          <span>
            <kbd className="rounded border px-1 font-mono">↵</kbd> {t("Select")}
          </span>
          <span>
            <kbd className="rounded border px-1 font-mono">{t("Esc")}</kbd> {t("Close")}
          </span>
        </div>
      </PopoverContent>
    </Popover>
  );
}
