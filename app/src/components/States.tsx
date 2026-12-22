import { t } from "@/lib/i18n";
import type { LucideIcon } from "lucide-react-native";
import { TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { errorMessage } from "@/lib/api-client";

import { IconTile } from "./IconTile";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { Text } from "./ui/text";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

/** The web's EmptyState: a tile, a title, a line of help. */
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <View className="items-center gap-3 px-6 py-10">
      <IconTile icon={icon} size="lg" tone="brand" />
      <Text className="text-center text-base font-semibold">{title}</Text>
      {description && (
        <Text className="text-center text-sm text-muted-foreground">{description}</Text>
      )}
      {action}
    </View>
  );
}

/** A failed request, in words, with a way to try again. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <View className="items-center gap-3 px-6 py-10" accessibilityRole="alert">
      <IconTile icon={TriangleAlert} size="lg" tone="expense" />
      <Text className="text-center text-sm text-muted-foreground">
        {errorMessage(error, t("Could not load this."))}
      </Text>
      {onRetry && (
        <Button variant="outline" size="sm" onPress={onRetry}>
          {t("Try again")}
        </Button>
      )}
    </View>
  );
}

/** Row placeholders while a list loads. */
export function LoadingRows({ count = 6 }: { count?: number }) {
  return (
    <View className="gap-3 px-4 py-4" accessibilityLabel={t("Loading")}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} className="flex-row items-center gap-3">
          <Skeleton className="size-9 rounded-lg" />
          <View className="flex-1 gap-1.5">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </View>
          <Skeleton className="h-4 w-16" />
        </View>
      ))}
    </View>
  );
}
