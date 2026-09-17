import { Search, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCategories } from "@/hooks/useCategories";
import { cn } from "@/lib/utils";

export interface FilterState {
  search: string;
  categories: string[];
  sortBy: "date" | "amount" | "description" | "created" | "confidence";
  sortOrder: "asc" | "desc";
  dateRange: DateRange | undefined;
  aiCategorized: boolean;
}

interface TransactionFiltersProps {
  onFiltersChange: (filters: FilterState) => void;
  className?: string;
  dateRange?: DateRange | undefined;
  aiEnabled?: boolean;
}

/** The values are `<sortBy>:<sortOrder>` exactly as `transactionQuery` on the
 *  server spells them; anything else comes back as a validation error. */
const sortOptions = [
  { value: "date:desc", label: "Date (newest first)" },
  { value: "date:asc", label: "Date (oldest first)" },
  { value: "amount:desc", label: "Amount (high to low)" },
  { value: "amount:asc", label: "Amount (low to high)" },
  { value: "description:asc", label: "Description (A-Z)" },
  { value: "description:desc", label: "Description (Z-A)" },
  { value: "confidence:desc", label: "AI confidence (high to low)" },
  { value: "confidence:asc", label: "AI confidence (low to high)" },
];

const defaultSort = "date:desc";

/** Long enough that a typed word is one request, short enough to feel live. */
const searchDebounceMs = 300;

export default function TransactionFilters({
  onFiltersChange,
  className,
  dateRange,
  aiEnabled,
}: TransactionFiltersProps) {
  // What the box shows, and the debounced value the query actually uses.
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [sortValue, setSortValue] = useState(defaultSort);
  const [aiCategorized, setAiCategorized] = useState(false);
  const [_isMobile, setIsMobile] = useState(false);

  const { categories: expenseCats } = useCategories("expense");
  const { categories: incomeCats } = useCategories("income");

  const allCategories = useMemo(
    () => [
      ...expenseCats.map((c) => ({
        value: c.name,
        label: `${c.emoji} ${c.name.charAt(0).toUpperCase() + c.name.slice(1)}`,
      })),
      ...incomeCats.map((c) => ({
        value: c.name,
        label: `${c.emoji} ${c.name.charAt(0).toUpperCase() + c.name.slice(1)}`,
      })),
    ],
    [expenseCats, incomeCats],
  );

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Without this every keystroke was its own request to /api/transactions.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), searchDebounceMs);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const clearSearch = useCallback(() => {
    setSearchInput("");
    setSearch("");
  }, []);

  const toggleCategory = (category: string) => {
    setSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category],
    );
  };

  const clearFilters = () => {
    clearSearch();
    setSelectedCategories([]);
    setSortValue(defaultSort);
    setAiCategorized(false);
  };

  const hasActiveFilters =
    searchInput || selectedCategories.length > 0 || sortValue !== defaultSort || aiCategorized;

  const [sortBy, sortOrder] = sortValue.split(":") as [
    FilterState["sortBy"],
    FilterState["sortOrder"],
  ];

  const filters = useMemo(
    () => ({
      search,
      categories: selectedCategories,
      sortBy,
      sortOrder,
      dateRange,
      aiCategorized,
    }),
    [search, selectedCategories, sortBy, sortOrder, dateRange, aiCategorized],
  );

  useEffect(() => {
    onFiltersChange(filters);
  }, [filters, onFiltersChange]);

  const activeFilterCount =
    (searchInput ? 1 : 0) +
    selectedCategories.length +
    (sortValue !== defaultSort ? 1 : 0) +
    (aiCategorized ? 1 : 0);

  const availableSortOptions = aiEnabled
    ? sortOptions
    : sortOptions.filter((o) => !o.value.startsWith("confidence:"));

  return (
    <div className={cn("space-y-4", className)}>
      {/* Main filter bar */}
      <div className="flex flex-col gap-3 sm:flex-row">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
          <Input
            placeholder="Search transactions..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9"
          />
          {searchInput && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-1/2 right-1 h-7 w-7 -translate-y-1/2"
              onClick={clearSearch}
            >
              <X className="h-3 w-3" />
            </Button>
          )}
        </div>

        {/* Sort */}
        <Select value={sortValue} onValueChange={setSortValue}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            {availableSortOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Category Filter Popover */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className="gap-2">
              <SlidersHorizontal className="h-4 w-4" />
              <span className="hidden sm:inline">Categories</span>
              {selectedCategories.length > 0 && (
                <Badge variant="secondary" className="ml-1">
                  {selectedCategories.length}
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="max-h-[400px] w-[280px] overflow-y-auto p-4" align="end">
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-sm font-medium">Expense Categories</p>
                <div className="space-y-2">
                  {expenseCats.map((cat) => (
                    <div key={`expense-${cat.id}`} className="flex items-center space-x-2">
                      <Checkbox
                        id={`expense-${cat.name}`}
                        checked={selectedCategories.includes(cat.name)}
                        onCheckedChange={() => toggleCategory(cat.name)}
                      />
                      <label htmlFor={`expense-${cat.name}`} className="cursor-pointer text-sm">
                        {cat.emoji} {cat.name.charAt(0).toUpperCase() + cat.name.slice(1)}
                      </label>
                    </div>
                  ))}
                </div>
              </div>
              <div className="border-t pt-3">
                <p className="mb-2 text-sm font-medium">Income Categories</p>
                <div className="space-y-2">
                  {incomeCats.map((cat) => (
                    <div key={`income-${cat.id}`} className="flex items-center space-x-2">
                      <Checkbox
                        id={`income-${cat.name}`}
                        checked={selectedCategories.includes(cat.name)}
                        onCheckedChange={() => toggleCategory(cat.name)}
                      />
                      <label htmlFor={`income-${cat.name}`} className="cursor-pointer text-sm">
                        {cat.emoji} {cat.name.charAt(0).toUpperCase() + cat.name.slice(1)}
                      </label>
                    </div>
                  ))}
                </div>
              </div>
              {selectedCategories.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={() => setSelectedCategories([])}
                >
                  Clear categories
                </Button>
              )}
            </div>
            {aiEnabled && (
              <div className="border-t pt-3">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="ai-categorized"
                    checked={aiCategorized}
                    onCheckedChange={(checked) => setAiCategorized(checked === true)}
                  />
                  <label htmlFor="ai-categorized" className="cursor-pointer text-sm">
                    AI categorized only
                  </label>
                </div>
              </div>
            )}
          </PopoverContent>
        </Popover>

        {/* Clear all */}
        {hasActiveFilters && (
          <Button variant="ghost" size="icon" onClick={clearFilters} className="shrink-0">
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Active filters display */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap gap-2">
          {searchInput && (
            <Badge variant="secondary" className="gap-1">
              Search: {searchInput}
              <button onClick={clearSearch} className="hover:text-destructive ml-1">
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {selectedCategories.map((cat) => (
            <Badge key={cat} variant="secondary" className="gap-1">
              {allCategories.find((c) => c.value === cat)?.label || cat}
              <button onClick={() => toggleCategory(cat)} className="hover:text-destructive ml-1">
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
          {sortValue !== defaultSort && (
            <Badge variant="secondary" className="gap-1">
              {sortOptions.find((o) => o.value === sortValue)?.label}
              <button
                onClick={() => setSortValue(defaultSort)}
                className="hover:text-destructive ml-1"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {aiCategorized && (
            <Badge variant="secondary" className="gap-1">
              AI categorized
              <button
                onClick={() => setAiCategorized(false)}
                className="hover:text-destructive ml-1"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
        </div>
      )}
    </div>
  );
}
