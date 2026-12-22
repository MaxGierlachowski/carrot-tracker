import { t } from "@/lib/i18n";
import { View } from "react-native";

import { budgetToneClasses } from "@/lib/design/variants";
import type { BudgetStatus } from "@/shared/types";

import { cn } from "~/lib/utils";

import { Text } from "./ui/text";

interface BudgetMeterProps {
  status: Pick<BudgetStatus, "share" | "pace" | "tone" | "isActive">;
  spentLabel: string;
  leftLabel: string;
  size?: "default" | "lg";
  className?: string;
}

/** The web's BudgetMeter: how much is used, with a line where an even pace would be today. */
export function BudgetMeter({
  status,
  spentLabel,
  leftLabel,
  size = "default",
  className,
}: BudgetMeterProps) {
  const percent = Math.round(Math.min(status.share, 1) * 100);
  const tone = budgetToneClasses[status.tone];
  return (
    <View className={cn("gap-1.5", className)}>
      <View className="flex-row justify-between gap-2">
        <Text className="text-sm font-semibold">{spentLabel}</Text>
        <Text className={cn("text-sm", tone.label)}>{leftLabel}</Text>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={t("Budget used")}
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        className={cn("relative rounded-full bg-muted", size === "lg" ? "h-3.5" : "h-2.5")}
      >
        <View className={cn("h-full rounded-full", tone.bar)} style={{ width: `${percent}%` }} />
        {status.isActive && (
          <View
            className="absolute -top-[3px] -bottom-[3px] w-0.5 rounded-sm bg-foreground/55"
            style={{ left: `${Math.round(status.pace * 100)}%` }}
          />
        )}
      </View>
    </View>
  );
}
