import { Search } from "lucide-react";
import { useEffect, useState } from "react";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCategories } from "@/hooks/useCategories";
import { getCategoryLabel } from "@/lib/categories";
import { msg, t } from "@/lib/i18n";

/** A category name, or one of these views. */
export const allCategories = "__all";
export const needsReview = "__review";
export const byAi = "__ai";

export const sortOptions = [
  { value: "date:desc", label: msg("Newest first") },
  { value: "date:asc", label: msg("Oldest first") },
  { value: "amount:desc", label: msg("Highest amount") },
  { value: "amount:asc", label: msg("Lowest amount") },
  { value: "description:asc", label: msg("Description A to Z") },
  { value: "confidence:asc", label: msg("Least sure AI first") },
] as const;
export type SortValue = (typeof sortOptions)[number]["value"];

interface ListToolbarProps {
  search: string;
  onSearch: (value: string) => void;
  category: string;
  onCategory: (value: string) => void;
  sort: SortValue;
  onSort: (value: SortValue) => void;
  aiEnabled: boolean;
  /** Filters after the category and sort selects, e.g. the period. */
  children?: React.ReactNode;
}

/** Waits this long after the last keystroke, so a typed word is one request. */
const searchDelayMs = 300;

/** Search, category and sort for the Transactions page. */
export function ListToolbar({
  search,
  onSearch,
  category,
  onCategory,
  sort,
  onSort,
  aiEnabled,
  children,
}: ListToolbarProps) {
  const [text, setText] = useState(search);
  const { categories } = useCategories();

  useEffect(() => setText(search), [search]);
  useEffect(() => {
    if (text === search) return;
    const timer = setTimeout(() => onSearch(text.trim()), searchDelayMs);
    return () => clearTimeout(timer);
  }, [text, search, onSearch]);

  return (
    <div className="flex flex-col gap-3">
      <Field id="transaction-search" label={t("Search")} hideLabel>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="transaction-search"
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("Search description, merchant or amount")}
            className="pl-9"
          />
        </div>
      </Field>
      <div className="flex flex-wrap items-end gap-2">
        {children}
        <Field id="transaction-category" label={t("Category")} hideLabel className="max-sm:flex-1">
          <Select value={category} onValueChange={onCategory}>
            <SelectTrigger id="transaction-category" className="w-full sm:w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={allCategories}>{t("All categories")}</SelectItem>
              <SelectItem value={needsReview}>{t("Needs review")}</SelectItem>
              {aiEnabled && <SelectItem value={byAi}>{t("Categorized by AI")}</SelectItem>}
              <SelectSeparator />
              {(["expense", "income"] as const).map((type) => (
                <SelectGroup key={type}>
                  <SelectLabel>{type === "expense" ? t("Expenses") : t("Income")}</SelectLabel>
                  {categories
                    .filter((c) => c.type === type)
                    .map((c) => (
                      <SelectItem key={c.id} value={c.name}>
                        <span aria-hidden="true">{c.emoji}</span> {getCategoryLabel(c.name)}
                      </SelectItem>
                    ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="transaction-sort" label={t("Sort by")} hideLabel className="max-sm:flex-1">
          <Select value={sort} onValueChange={(v) => onSort(v as SortValue)}>
            <SelectTrigger id="transaction-sort" className="w-full sm:w-[170px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sortOptions
                .filter((o) => aiEnabled || !o.value.startsWith("confidence"))
                .map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {t(o.label)}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
    </div>
  );
}
