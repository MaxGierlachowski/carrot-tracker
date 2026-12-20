import { View, type ViewProps } from "react-native";

import { cn } from "~/lib/utils";

import { Text } from "./text";

interface CardProps extends ViewProps {
  className?: string;
}

/** The web's SectionCard surface: card colour, hairline border, rounded-xl. */
export function Card({ className, ...props }: CardProps) {
  return <View className={cn("rounded-xl border border-border bg-card", className)} {...props} />;
}

interface CardHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function CardHeader({ title, description, action }: CardHeaderProps) {
  return (
    <View className="flex-row items-start justify-between gap-3 px-5 pt-5 pb-3">
      <View className="flex-1 gap-1">
        <Text className="text-lg font-semibold" accessibilityRole="header">
          {title}
        </Text>
        {description && <Text className="text-sm text-muted-foreground">{description}</Text>}
      </View>
      {action}
    </View>
  );
}
