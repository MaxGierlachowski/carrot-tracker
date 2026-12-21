import { Check, ChevronsUpDown, RefreshCw } from "lucide-react";
import { useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface ModelComboboxProps {
  id: string;
  value: string;
  models: string[];
  isLoading: boolean;
  disabled?: boolean;
  /** What an empty value means, e.g. "Server default (gpt-4o-mini)". */
  defaultLabel?: string;
  ariaDescribedBy?: string;
  onChange: (model: string) => void;
  onRefresh: () => void;
}

const option =
  "flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";

/** Pick a model the endpoint offers, or type any other model id. */
export function ModelCombobox({
  id,
  value,
  models,
  isLoading,
  disabled,
  defaultLabel = t("Server default"),
  ariaDescribedBy,
  onChange,
  onRefresh,
}: ModelComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const listId = useId();
  const q = query.trim().toLowerCase();
  const filtered = models.filter((m) => m.toLowerCase().includes(q));
  const choose = (model: string) => {
    onChange(model);
    setIsOpen(false);
  };

  return (
    <Popover
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        if (open) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-describedby={ariaDescribedBy}
          disabled={disabled}
          className="flex h-11 w-full items-center justify-between gap-2 rounded-md border border-input bg-card px-3 text-left text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 sm:h-10 sm:text-sm"
        >
          <span className={cn("truncate", !value && "text-muted-foreground")}>
            {value || defaultLabel}
          </span>
          <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-1">
        <Input
          aria-label={t("Search or type a model id")}
          placeholder={t("Search or type a model id")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mb-1"
        />
        <ul id={listId} aria-label={t("Models")} className="max-h-60 overflow-y-auto">
          <li>
            <button type="button" className={option} onClick={() => choose("")}>
              <Check aria-hidden="true" className={cn("size-4", value && "invisible")} />
              {defaultLabel}
            </button>
          </li>
          {isLoading && (
            <li className="px-2 py-2 text-sm text-muted-foreground">{t("Loading models…")}</li>
          )}
          {filtered.map((m) => (
            <li key={m}>
              <button type="button" className={option} onClick={() => choose(m)}>
                <Check aria-hidden="true" className={cn("size-4", value !== m && "invisible")} />
                <span className="truncate">{m}</span>
              </button>
            </li>
          ))}
          {q && !models.some((m) => m.toLowerCase() === q) && (
            <li>
              <button type="button" className={option} onClick={() => choose(query.trim())}>
                <span className="size-4" aria-hidden="true" />
                {t("Use “{query}”", { query: query.trim() })}
              </button>
            </li>
          )}
        </ul>
        <button
          type="button"
          className={cn(option, "mt-1 border-t text-xs text-muted-foreground")}
          onClick={onRefresh}
        >
          <RefreshCw aria-hidden="true" className="size-3.5" />
          {t("Refresh model list")}
        </button>
      </PopoverContent>
    </Popover>
  );
}
