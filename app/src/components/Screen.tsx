import type { ReactNode } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useColors } from "~/lib/theme";
import { cn } from "~/lib/utils";

import { Text } from "./ui/text";

interface ScreenProps {
  title?: string;
  subtitle?: string;
  /** Above the title, e.g. the tracker switcher. */
  top?: ReactNode;
  children: ReactNode;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  /** Called near the end of the scroll, for endless lists. */
  onEndReached?: () => void;
  className?: string;
}

/** A tab's page: safe area, the web's PageHeader, pull to refresh. */
export function Screen({
  title,
  subtitle,
  top,
  children,
  onRefresh,
  isRefreshing = false,
  onEndReached,
  className,
}: ScreenProps) {
  const colors = useColors();
  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-background">
      <ScrollView
        contentContainerClassName={cn("pb-10", className)}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh && (
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={colors.brand}
              colors={[colors.brand]}
            />
          )
        }
        onScroll={({ nativeEvent: { layoutMeasurement, contentOffset, contentSize } }) => {
          if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 400) {
            onEndReached?.();
          }
        }}
        scrollEventThrottle={200}
      >
        {top}
        {title && (
          <View className="gap-1 px-4 pt-3 pb-4">
            <Text variant="title">{title}</Text>
            {subtitle && <Text className="text-sm text-muted-foreground">{subtitle}</Text>}
          </View>
        )}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
