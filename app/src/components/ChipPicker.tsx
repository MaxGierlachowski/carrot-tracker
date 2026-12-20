import { ScrollView, View } from "react-native";

import { Chip } from "./ui/chip";

interface ChipPickerProps<T extends string> {
  value: T;
  options: { value: T; label: string; emoji?: string }[];
  onChange: (value: T) => void;
  label: string;
  /** Wrap onto more lines instead of scrolling sideways, so every option stays in sight. */
  wrap?: boolean;
}

/** One value out of a short list, as a row of chips (the web's CategoryChips). */
export function ChipPicker<T extends string>({
  value,
  options,
  onChange,
  label,
  wrap = false,
}: ChipPickerProps<T>) {
  const chips = options.map((option) => (
    <Chip
      key={option.value}
      label={option.label}
      emoji={option.emoji}
      isSelected={option.value === value}
      onPress={() => onChange(option.value)}
    />
  ));
  if (wrap) {
    return (
      <View className="flex-row flex-wrap gap-2" accessibilityLabel={label}>
        {chips}
      </View>
    );
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-2"
      accessibilityLabel={label}
      keyboardShouldPersistTaps="handled"
    >
      {chips}
    </ScrollView>
  );
}
