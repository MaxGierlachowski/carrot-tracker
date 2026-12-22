import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ListType } from "@/hooks/useTransactions";
import { type Message, msg, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type TypeFilter = ListType | "all";

interface TypeTabsProps {
  value: TypeFilter;
  onChange: (value: TypeFilter) => void;
  withTransfers?: boolean;
  /** Full width (mobile). */
  block?: boolean;
  className?: string;
}

const options: { value: TypeFilter; label: Message }[] = [
  { value: "all", label: msg("All") },
  { value: "expense", label: msg("Expenses") },
  { value: "income", label: msg("Income") },
  { value: "transfer", label: msg("Transfers") },
];

/** Segmented All / Expenses / Income (/ Transfers) view filter. */
export function TypeTabs({ value, onChange, withTransfers, block, className }: TypeTabsProps) {
  return (
    <Tabs value={value} onValueChange={(next) => onChange(next as TypeFilter)}>
      <TabsList aria-label={t("Show")} className={cn(block && "w-full", className)}>
        {options
          .filter((o) => withTransfers || o.value !== "transfer")
          .map((o) => (
            // The tabs filter one list rather than switch panels, so there is no
            // panel to point at; Radix's dangling aria-controls fails axe.
            <TabsTrigger key={o.value} value={o.value} aria-controls={undefined}>
              {t(o.label)}
            </TabsTrigger>
          ))}
      </TabsList>
    </Tabs>
  );
}
