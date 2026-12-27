import { type Message, msg, t } from "@/lib/i18n";
import { useUpdateProgress } from "@mxgi/app-kit/native";
import type { UpdateProgress } from "@mxgi/app-kit/updates";
import { X } from "lucide-react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { updater } from "~/lib/updates";

import { Button } from "./ui/button";
import { Text } from "./ui/text";

/** Height of Android's bottom navigation above the system inset. */
const TAB_BAR = 80;
const HEIGHT = 64;

const titles: Record<UpdateProgress["phase"], Message> = {
  downloading: msg("Downloading update"),
  ready: msg("Update ready"),
  installing: msg("Installing update"),
  failed: msg("Update failed"),
};

/** Room the tabs leave for the banner, so it covers neither the Add button nor the end of a list. */
export const useUpdateBannerSpace = () => (useUpdateProgress(updater) ? HEIGHT + 12 : 0);

/**
 * Above the tab bar from the accepted update to its installation. Only Google Play reports
 * progress (docs/app-updates.md).
 */
export function UpdateBanner() {
  const insets = useSafeAreaInsets();
  const progress = useUpdateProgress(updater);
  if (!progress) return null;

  const { phase, percent } = progress;
  const isLoading = phase === "downloading";
  const isFailed = phase === "failed";
  return (
    <View
      className="absolute inset-x-3 flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 shadow-lg"
      style={{ bottom: TAB_BAR + insets.bottom + 8, height: HEIGHT }}
    >
      <View className="flex-1 gap-2">
        <View className="flex-row justify-between gap-2">
          <Text
            variant="label"
            accessibilityLiveRegion="polite"
            numberOfLines={1}
            className="flex-1"
          >
            {t(titles[phase])}
          </Text>
          {isLoading && percent !== null && (
            <Text variant="label" className="text-muted-foreground">
              {percent} %
            </Text>
          )}
        </View>
        {isLoading && (
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={t(titles[phase])}
            accessibilityValue={{ min: 0, max: 100, now: percent ?? 0 }}
            className="h-1 overflow-hidden rounded-full bg-muted"
          >
            <View className="h-full bg-brand" style={{ width: `${percent ?? 0}%` }} />
          </View>
        )}
      </View>
      {(phase === "ready" || isFailed) && (
        <Button size="sm" onPress={() => void updater.proceed()}>
          {isFailed ? t("Try again") : t("Install")}
        </Button>
      )}
      {isFailed && (
        <Button
          size="icon"
          variant="ghost"
          icon={X}
          accessibilityLabel={t("Close")}
          onPress={updater.close}
        />
      )}
    </View>
  );
}
