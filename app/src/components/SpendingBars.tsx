import { View } from "react-native";

import { formatCurrency } from "@/lib/format";
import type { SpendingBar } from "@/lib/spendingBars";

import { cn } from "~/lib/utils";

import { Text } from "./ui/text";

/** The web SpendingCard's bars: label, a bar in a chart colour, the amount. */
export function SpendingBars({ bars }: { bars: SpendingBar[] }) {
  return (
    <View className="gap-3.5">
      {bars.map((bar) => (
        <View
          key={bar.key}
          className="flex-row items-center gap-3"
          accessible
          accessibilityLabel={`${bar.label}: ${formatCurrency(bar.amount)}`}
        >
          <Text
            className={cn("w-[120px] text-sm", bar.isRest && "text-muted-foreground")}
            numberOfLines={1}
          >
            {bar.emoji ? `${bar.emoji} ` : ""}
            {bar.label}
          </Text>
          <View className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <View
              className={cn("h-full rounded-full", bar.color)}
              style={{ width: `${bar.fill * 100}%` }}
            />
          </View>
          <Text
            className="w-[92px] text-right text-sm font-semibold"
            style={{ fontVariant: ["tabular-nums"] }}
            numberOfLines={1}
          >
            {formatCurrency(bar.amount)}
          </Text>
        </View>
      ))}
    </View>
  );
}
