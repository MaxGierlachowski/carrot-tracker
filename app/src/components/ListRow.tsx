import type { LucideIcon } from "lucide-react-native";
import { ChevronRight } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { IconTile } from "./IconTile";
import { Icon } from "./ui/icon";
import { Text } from "./ui/text";

interface ListRowProps {
  label: string;
  description?: string | null;
  icon?: LucideIcon;
  /** Shown on the right; a chevron when the row opens something. */
  trailing?: ReactNode;
  onPress?: () => void;
}

/** One line of a settings list: icon, label, a line of detail. */
export function ListRow({ label, description, icon, trailing, onPress }: ListRowProps) {
  const content = (
    <>
      {icon && <IconTile icon={icon} />}
      <View className="flex-1">
        <Text className="text-base font-medium" numberOfLines={1}>
          {label}
        </Text>
        {description ? (
          <Text variant="caption" numberOfLines={2}>
            {description}
          </Text>
        ) : null}
      </View>
      {trailing ?? (onPress && <Icon as={ChevronRight} color="muted-foreground" size={18} />)}
    </>
  );
  const className = "min-h-14 flex-row items-center gap-3 px-4 py-3";
  if (!onPress) return <View className={className}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className={`${className} active:bg-muted`}
    >
      {content}
    </Pressable>
  );
}

/** A hairline between rows of a card. */
export function Divider() {
  return <View className="h-px bg-border" />;
}
