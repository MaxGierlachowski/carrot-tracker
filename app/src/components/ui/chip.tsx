import { Pressable } from "react-native";

import { cn } from "~/lib/utils";

import { Text } from "./text";

interface ChipProps {
  label: string;
  isSelected?: boolean;
  onPress: () => void;
  emoji?: string;
}

/** A pill to pick one of a few values: periods, categories. */
export function Chip({ label, isSelected = false, onPress, emoji }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      onPress={onPress}
      className={cn(
        "h-9 flex-row items-center gap-1.5 rounded-full border px-3.5",
        isSelected ? "border-primary bg-primary" : "border-border bg-card active:bg-muted",
      )}
    >
      {emoji && <Text className="text-sm">{emoji}</Text>}
      <Text
        variant="label"
        className={isSelected ? "text-primary-foreground" : "text-foreground"}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}
