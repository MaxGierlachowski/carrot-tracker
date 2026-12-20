import { router } from "expo-router";
import { View } from "react-native";

import { formatSignedCurrency } from "@/lib/format";
import { compactSubLine } from "@/lib/rowDisplay";
import { formatDayHeading, groupBy, netTotal } from "@/lib/transactionDisplay";
import type { TransactionRow } from "@/lib/transactionQuery";

import { showTransfer } from "~/lib/transfers";
import { useDescribeCategory } from "~/lib/useDescribeCategory";

import { TransactionItem } from "./TransactionItem";
import { Text } from "./ui/text";

interface DayListProps {
  rows: TransactionRow[];
  /** Select mode: the chosen row ids, and what a tap does instead of opening. */
  selected?: Set<string>;
  onToggle?: (row: TransactionRow) => void;
}

/** The web's MobileDayList: rows grouped by day under a heading with the day's net total. */
export function DayList({ rows, selected, onToggle }: DayListProps) {
  const describe = useDescribeCategory();
  return (
    <View>
      {groupBy(rows, (r) => r.date).map((group) => {
        const total = netTotal(group.rows);
        return (
          <View key={group.key}>
            <View className="flex-row justify-between px-4 pt-5 pb-1.5">
              <Text variant="overline" accessibilityRole="header">
                {formatDayHeading(group.key)}
              </Text>
              {total !== null && (
                <Text variant="overline" style={{ fontVariant: ["tabular-nums"] }}>
                  {formatSignedCurrency(total, "neutral")}
                </Text>
              )}
            </View>
            <View className="border-t border-border">
              {group.rows.map((row) => (
                <TransactionItem
                  key={`${row.type}-${row.id}`}
                  row={row}
                  sub={compactSubLine(row, describe)}
                  isSelected={
                    selected && row.type !== "transfer" ? selected.has(row.id) : undefined
                  }
                  onPress={
                    row.type === "transfer"
                      ? selected
                        ? undefined
                        : () => showTransfer(row)
                      : onToggle
                        ? () => onToggle(row)
                        : () =>
                            router.push({ pathname: "/transaction/[id]", params: { id: row.id } })
                  }
                />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}
