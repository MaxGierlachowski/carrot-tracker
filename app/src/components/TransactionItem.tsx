import { ArrowLeftRight, ArrowUpRight, CreditCard } from "lucide-react-native";
import { Pressable, View } from "react-native";

import type { TransactionRow } from "@/lib/transactionQuery";

import { Amount } from "./Amount";
import { IconTile } from "./IconTile";
import { MerchantAvatar } from "./MerchantAvatar";
import { Text } from "./ui/text";

interface TransactionItemProps {
  row: TransactionRow;
  sub: string;
  onPress?: () => void;
}

/** A row's lead: the merchant's logo or initials, else a tile saying what it is (web TxLead). */
function Lead({ row }: { row: TransactionRow }) {
  if (row.type === "transfer") return <IconTile icon={ArrowLeftRight} tone="transfer" />;
  if (row.merchant)
    return <MerchantAvatar name={row.merchant.name} logoUrl={row.merchant.logoUrl} />;
  if (row.type === "income") return <IconTile icon={ArrowUpRight} tone="income" />;
  return <IconTile icon={CreditCard} />;
}

/** The web's TxItem: one transaction in a phone list. The whole row is the tap target. */
export function TransactionItem({ row, sub, onPress }: TransactionItemProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.description}, ${sub}`}
      disabled={!onPress}
      onPress={onPress}
      className="min-h-16 flex-row items-center gap-3 border-b border-border bg-card px-4 py-2 active:bg-muted"
    >
      <Lead row={row} />
      <View className="min-w-0 flex-1">
        <Text className="text-base font-medium" numberOfLines={1}>
          {row.description}
        </Text>
        <Text variant="caption" numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <Amount value={row.amount} kind={row.type} />
    </Pressable>
  );
}
