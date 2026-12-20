import { ArrowLeftRight } from "lucide-react-native";
import { View } from "react-native";

import { amountKindText, expenseTint } from "@/lib/design/variants";
import { type AmountKind, formatSignedCurrency } from "@/lib/format";

import { cn } from "~/lib/utils";

import { Icon } from "./ui/icon";
import { Text } from "./ui/text";

export type AmountSize = "list" | "kpi" | "hero";

interface AmountProps {
  /** Expenses and incomes may be passed as stored (positive); the kind decides the sign. */
  value: number;
  kind: AmountKind;
  size?: AmountSize;
  /** Colour an expense red. Lists keep expenses in ink. */
  tint?: boolean;
  className?: string;
}

const sizeClasses: Record<AmountSize, string> = {
  list: "text-sm font-semibold",
  kpi: "text-2xl font-semibold tracking-[-0.5px]",
  hero: "text-[32px] leading-[40px] font-bold tracking-[-1px]",
};

/** The web's Amount: always signed (true minus), tabular figures, coloured by kind. */
export function Amount({ value, kind, size = "list", tint = false, className }: AmountProps) {
  const text = formatSignedCurrency(value, kind);
  return (
    <View className="flex-row items-center gap-1" accessible accessibilityLabel={text}>
      {kind === "transfer" && <Icon as={ArrowLeftRight} color="transfer" size={13} />}
      <Text
        className={cn(
          sizeClasses[size],
          // A zero carries no sign, so it carries no colour either.
          value !== 0 && amountKindText[kind],
          tint && kind === "expense" && value !== 0 && expenseTint,
          className,
        )}
        style={{ fontVariant: ["tabular-nums"] }}
        numberOfLines={1}
      >
        {text}
      </Text>
    </View>
  );
}
