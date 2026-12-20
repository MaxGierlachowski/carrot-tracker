import { ArrowLeftRight, ArrowUpRight, Check, CreditCard } from "lucide-react-native";
import { Pressable, View } from "react-native";

import type { TransactionRow } from "@/lib/transactionQuery";

import { cn } from "~/lib/utils";

import { Amount } from "./Amount";
import { IconTile } from "./IconTile";
import { MerchantAvatar } from "./MerchantAvatar";
import { Icon } from "./ui/icon";
import { Text } from "./ui/text";

interface TransactionItemProps {
  row: TransactionRow;
  sub: string;
  onPress?: () => void;
  /** Set while the list is in select mode. */
  isSelected?: boolean;
  /** Shown under the amount, e.g. "of 185,00 €" when only part counts. */
  amountCaption?: string | null;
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
export function TransactionItem({
  row,
  sub,
  onPress,
  isSelected,
  amountCaption,
}: TransactionItemProps) {
  const isSelecting = isSelected !== undefined;
  return (
    <Pressable
      accessibilityRole={isSelecting ? "checkbox" : "button"}
      accessibilityState={isSelecting ? { checked: isSelected } : undefined}
      accessibilityLabel={`${row.description}, ${sub}`}
      disabled={!onPress}
      onPress={onPress}
      className={cn(
        "min-h-16 flex-row items-center gap-3 border-b border-border bg-card px-4 py-2 active:bg-muted",
        isSelected && "bg-brand-soft",
      )}
    >
      {isSelecting && (
        <View
          className={cn(
            "size-5 items-center justify-center rounded-full border-[1.5px]",
            isSelected ? "border-primary bg-primary" : "border-input",
          )}
        >
          {isSelected && <Icon as={Check} size={12} color="primary-foreground" />}
        </View>
      )}
      <Lead row={row} />
      <View className="min-w-0 flex-1">
        <Text className="text-base font-medium" numberOfLines={1}>
          {row.description}
        </Text>
        <Text variant="caption" numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <View className="items-end">
        <Amount value={row.amount} kind={row.type} />
        {amountCaption && <Text variant="caption">{amountCaption}</Text>}
      </View>
    </Pressable>
  );
}
