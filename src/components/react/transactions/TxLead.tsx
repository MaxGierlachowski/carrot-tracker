import { ArrowLeftRight, ArrowUpRight, CreditCard, Gift } from "lucide-react";

import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import type { TransactionRow } from "@/hooks/useTransactions";

interface TxLeadProps {
  row: TransactionRow;
}

/** A row's lead: the merchant's logo or initials, else a tile saying what it is. */
export function TxLead({ row }: TxLeadProps) {
  if (row.type === "transfer") {
    return <MerchantAvatar fallbackIcon={ArrowLeftRight} fallbackKind="transfer" />;
  }
  if (row.isHidden) return <MerchantAvatar fallbackIcon={Gift} />;
  if (row.merchant) {
    return <MerchantAvatar name={row.merchant.name} logoUrl={row.merchant.logoUrl} />;
  }
  if (row.type === "income") {
    return <MerchantAvatar fallbackIcon={ArrowUpRight} fallbackKind="income" />;
  }
  return <MerchantAvatar fallbackIcon={CreditCard} />;
}
