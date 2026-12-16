import { View } from "react-native";

import type { AmountKind } from "@/lib/format";

import { cn } from "~/lib/utils";

import { Amount } from "./Amount";
import { Skeleton } from "./ui/skeleton";
import { Text } from "./ui/text";

interface StatCardProps {
  label: string;
  value: number;
  kind: AmountKind;
  caption?: string;
  /** `hero` is the ink Balance card. */
  variant?: "default" | "hero";
  isLoading?: boolean;
  className?: string;
}

/** The web's KpiCard: label, a signed amount and a caption. */
export function StatCard({
  label,
  value,
  kind,
  caption,
  variant = "default",
  isLoading = false,
  className,
}: StatCardProps) {
  const isHero = variant === "hero";
  const muted = isHero ? "text-primary-foreground/80" : "text-muted-foreground";
  return (
    <View
      className={cn(
        "gap-3",
        isHero ? "rounded-2xl bg-primary p-6" : "rounded-xl border border-border bg-card p-4",
        className,
      )}
    >
      <Text variant="label" className={muted}>
        {label}
      </Text>
      {isLoading ? (
        <Skeleton className={cn("h-8 w-2/3", isHero && "bg-primary-foreground/20")} />
      ) : (
        <Amount
          value={value}
          kind={kind}
          size={isHero ? "hero" : "kpi"}
          className={isHero ? "text-primary-foreground" : undefined}
        />
      )}
      {caption && <Text className={cn("text-xs", muted)}>{caption}</Text>}
    </View>
  );
}
