import { ScrollView } from "react-native";

import { Chip } from "./ui/chip";

interface ChipPickerProps {
  value: string;
  options: { value: string; label: string; emoji?: string }[];
  onChange: (value: string) => void;
  label: string;
}

/** One value out of a short list, as a row of chips (the web's CategoryChips). */
export function ChipPicker({ value, options, onChange, label }: ChipPickerProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-2"
      accessibilityLabel={label}
      keyboardShouldPersistTaps="handled"
    >
      {options.map((option) => (
        <Chip
          key={option.value}
          label={option.label}
          emoji={option.emoji}
          isSelected={option.value === value}
          onPress={() => onChange(option.value)}
        />
      ))}
    </ScrollView>
  );
}
