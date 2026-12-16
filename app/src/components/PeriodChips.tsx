import { ScrollView } from "react-native";

import { type Period, PERIODS } from "~/lib/period";

import { Chip } from "./ui/chip";

interface PeriodChipsProps {
  value: Period;
  onChange: (period: Period) => void;
}

/** The phone's stand-in for the web's date range picker. */
export function PeriodChips({ value, onChange }: PeriodChipsProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-2 px-4"
      accessibilityLabel="Period"
    >
      {PERIODS.map((period) => (
        <Chip
          key={period.value}
          label={period.label}
          isSelected={period.value === value}
          onPress={() => onChange(period.value)}
        />
      ))}
    </ScrollView>
  );
}
