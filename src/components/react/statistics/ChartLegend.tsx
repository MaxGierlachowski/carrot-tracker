import { type Message, t } from "@/lib/i18n";

interface ChartLegendProps {
  items: ReadonlyArray<{ key: string; label: Message; color: string }>;
}

/** Small swatches naming each series of a chart. */
export function ChartLegend({ items }: ChartLegendProps) {
  return (
    <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">
      {items.map((item) => (
        <li key={item.key} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-[3px]"
            style={{ backgroundColor: item.color }}
          />
          {t(item.label)}
        </li>
      ))}
    </ul>
  );
}
