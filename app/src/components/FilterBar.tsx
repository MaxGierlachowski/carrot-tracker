import { t } from "@/lib/i18n";
import { Calendar, ChevronLeft, ChevronRight, Wallet } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import {
  formatRangeLabel,
  rangePresets,
  resolveAccountSelection,
  shiftDateRange,
  toDateRange,
} from "@/lib/filters";
import { toDateString } from "@/lib/format";

import { useAccounts } from "~/lib/queries";
import { setFilters, setRange, useFilters } from "~/lib/filters";

import { DateField } from "./DateField";
import { Sheet, SheetOption } from "./Sheet";
import { Button } from "./ui/button";
import { Icon } from "./ui/icon";
import { Text } from "./ui/text";

interface FilterBarProps {
  /** Hide the account button where the screen has no account scope. */
  showAccount?: boolean;
}

/** The web's FilterBar: step through periods, pick one or a custom range, pick an account. */
export function FilterBar({ showAccount = true }: FilterBarProps) {
  const filters = useFilters();
  const range = toDateRange(filters);
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  return (
    <View className="flex-row gap-2 px-4">
      <View className="h-11 flex-1 flex-row items-stretch overflow-hidden rounded-md border border-input bg-card">
        <StepButton label={t("Previous period")} icon={ChevronLeft} range={range} direction={-1} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Period: {period}. Change", {
            period: formatRangeLabel(range),
          })}
          onPress={() => setIsPeriodOpen(true)}
          className="flex-1 flex-row items-center justify-center gap-2 border-x border-border px-2 active:bg-muted"
        >
          <Icon as={Calendar} color="muted-foreground" size={16} />
          <Text className="text-sm font-medium" numberOfLines={1}>
            {formatRangeLabel(range, { short: true })}
          </Text>
        </Pressable>
        <StepButton label={t("Next period")} icon={ChevronRight} range={range} direction={1} />
      </View>
      {showAccount && <AccountButton onPress={() => setIsAccountOpen(true)} />}

      {/* Mounted only while open, so the custom range starts from the current period. */}
      {isPeriodOpen && <PeriodSheet onClose={() => setIsPeriodOpen(false)} />}
      {isAccountOpen && <AccountSheet onClose={() => setIsAccountOpen(false)} />}
    </View>
  );
}

interface StepButtonProps {
  label: string;
  icon: typeof ChevronLeft;
  range: ReturnType<typeof toDateRange>;
  direction: 1 | -1;
}

function StepButton({ label, icon, range, direction }: StepButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!range}
      onPress={() => range && setRange(shiftDateRange(range, direction))}
      className="w-11 items-center justify-center active:bg-muted"
      style={range ? undefined : { opacity: 0.4 }}
    >
      <Icon as={icon} color="muted-foreground" size={18} />
    </Pressable>
  );
}

function AccountButton({ onPress }: { onPress: () => void }) {
  const { accountId } = useFilters();
  const { data: accounts = [], isSuccess } = useAccounts();
  const active = resolveAccountSelection(accounts, accountId);

  // A chosen account that is gone falls back to all accounts, as on the web.
  useEffect(() => {
    if (isSuccess && accountId && !active) setFilters({ accountId: null });
  }, [isSuccess, accountId, active]);

  if (accounts.length === 0) return null;
  const name = active?.name ?? t("All accounts");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("Account: {name}. Change", { name })}
      onPress={onPress}
      className="h-11 max-w-[45%] flex-row items-center gap-2 rounded-md border border-input bg-card px-3 active:bg-muted"
    >
      <Icon as={Wallet} color="muted-foreground" size={16} />
      <Text className="shrink text-sm font-medium" numberOfLines={1}>
        {name}
      </Text>
    </Pressable>
  );
}

interface SheetProps {
  onClose: () => void;
}

function PeriodSheet({ onClose }: SheetProps) {
  const range = toDateRange(useFilters());
  const label = formatRangeLabel(range);
  const today = toDateString(new Date());
  const [from, setFrom] = useState(range ? toDateString(range.from) : today);
  const [to, setTo] = useState(range ? toDateString(range.to) : today);

  const pick = (next: Parameters<typeof setRange>[0]) => {
    setRange(next);
    onClose();
  };

  return (
    <Sheet title={t("Period")} isOpen onClose={onClose}>
      {rangePresets.map((preset) => (
        <SheetOption
          key={t(preset.label)}
          label={t(preset.label)}
          isSelected={formatRangeLabel(preset.range()) === label}
          onPress={() => pick(preset.range())}
        />
      ))}
      <View className="gap-2 px-3 pt-4">
        <Text variant="label">{t("Custom range")}</Text>
        <View className="flex-row items-center gap-2">
          <View className="flex-1">
            <DateField label={t("From")} value={from} onChange={setFrom} />
          </View>
          <Text variant="caption">{t("to")}</Text>
          <View className="flex-1">
            <DateField label={t("To")} value={to} onChange={setTo} />
          </View>
        </View>
        <Button
          onPress={() => {
            const [start, end] = [from, to].sort();
            setFilters({ startDate: start, endDate: end });
            onClose();
          }}
        >
          {t("Show this range")}
        </Button>
      </View>
    </Sheet>
  );
}

function AccountSheet({ onClose }: SheetProps) {
  const { accountId } = useFilters();
  const { data: accounts = [] } = useAccounts();
  const active = resolveAccountSelection(accounts, accountId);

  const pick = (id: string | null) => {
    setFilters({ accountId: id });
    onClose();
  };

  return (
    <Sheet title={t("Account")} isOpen onClose={onClose}>
      <SheetOption label={t("All accounts")} isSelected={!active} onPress={() => pick(null)} />
      {accounts.map((account) => (
        <SheetOption
          key={account.id}
          label={account.name}
          isSelected={account.id === active?.id}
          onPress={() => pick(account.id)}
        />
      ))}
    </Sheet>
  );
}
