import { type Message, t } from "@/lib/i18n";
import * as Haptics from "expo-haptics";
import { Pressable, View } from "react-native";

import { cn } from "~/lib/utils";

import { Text } from "./text";

interface SegmentedProps<T extends string> {
  value: T;
  options: { value: T; label: string | Message }[];
  onChange: (value: T) => void;
  className?: string;
  label?: string;
}

/** The web's Tabs list: a muted track with the chosen segment raised. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  label,
}: SegmentedProps<T>) {
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      className={cn("flex-row rounded-lg bg-muted p-1", className)}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => {
              if (isActive) return;
              Haptics.selectionAsync().catch(() => {});
              onChange(option.value);
            }}
            className={cn(
              "h-9 flex-1 items-center justify-center rounded-md",
              isActive && "border border-border bg-card",
            )}
          >
            <Text
              variant="label"
              className={isActive ? "text-foreground" : "text-muted-foreground"}
              numberOfLines={1}
            >
              {t(option.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
