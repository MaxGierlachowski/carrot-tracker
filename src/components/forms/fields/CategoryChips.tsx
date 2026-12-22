import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCategories } from "@/hooks/useCategories";
import { EXPENSE_CATEGORIES, getCategoryLabel, INCOME_CATEGORIES } from "@/lib/categories";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { TransactionType } from "@/shared/types";

interface CategoryChipsProps {
  id: string;
  type: TransactionType;
  value: string;
  onChange: (value: string) => void;
}

/** The first categories as chips; "More…" holds the rest. */
const chipCount = 3;

const chipClass =
  "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-input bg-card px-3 text-sm whitespace-nowrap outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const selectedClass = "border-primary bg-primary text-primary-foreground";

/**
 * The mobile category picker: a horizontally scrolling radio group of chips,
 * so "More…" is never clipped. Picking from "More…" shows that category in
 * the last chip.
 */
export function CategoryChips({ id, type, value, onChange }: CategoryChipsProps) {
  const { categories } = useCategories(type);
  // The starting categories in their usual order first, the tracker's own after.
  const defaults: readonly string[] = type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const rank = (name: string) =>
    defaults.includes(name) ? defaults.indexOf(name) : defaults.length;
  const top = [...categories].sort((a, b) => rank(a.name) - rank(b.name)).slice(0, chipCount);
  const isOther = value !== "" && !top.some((c) => c.name === value);

  return (
    <div className="grid gap-1.5">
      <span id={`${id}-label`} className="text-sm font-medium">
        {t("Category")}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 py-0.5"
      >
        {top.map((category) => {
          const isSelected = value === category.name;
          return (
            <button
              key={category.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(isSelected ? "" : category.name)}
              className={cn(chipClass, isSelected && selectedClass)}
            >
              <span aria-hidden="true">{category.emoji}</span>
              {getCategoryLabel(category.name)}
            </button>
          );
        })}
        <Select value={isOther ? value : ""} onValueChange={onChange}>
          <SelectTrigger
            id={id}
            aria-label={t("More categories")}
            className={cn(
              chipClass,
              "w-auto data-[placeholder]:text-foreground data-[size=default]:h-10",
              isOther && selectedClass,
              isOther && "[&_svg:not([class*='text-'])]:text-primary-foreground",
            )}
          >
            <SelectValue placeholder={t("More…")} />
          </SelectTrigger>
          <SelectContent>
            {categories.map((category) => (
              <SelectItem key={category.id} value={category.name}>
                <span aria-hidden="true">{category.emoji}</span> {getCategoryLabel(category.name)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
