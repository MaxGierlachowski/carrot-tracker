import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAccounts } from "@/hooks/useAccounts";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface AccountSelectProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

/** Select v2 over the tracker's accounts. */
export function AccountSelect({ id, value, onChange, disabled, className }: AccountSelectProps) {
  const { accounts, isLoading } = useAccounts();
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled || isLoading}>
      <SelectTrigger id={id} className={cn("w-full", className)}>
        <SelectValue placeholder={isLoading ? t("Loading…") : t("Choose an account")} />
      </SelectTrigger>
      <SelectContent>
        {accounts.map((account) => (
          <SelectItem key={account.id} value={account.id}>
            {account.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
