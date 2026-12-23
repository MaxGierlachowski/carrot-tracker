import { t } from "@/lib/i18n";
import { useRef } from "react";
import { Linking, Pressable, View } from "react-native";

import { analyticsAvailable, setAnalyticsConsent, useAnalytics } from "~/lib/analytics";
import { DEFAULT_SERVER_URL } from "~/lib/session";

import { Sheet } from "./Sheet";
import { Button } from "./ui/button";
import { Text } from "./ui/text";

/** The privacy policy of the app as the stores publish it, whatever server the user picked. */
const PRIVACY_URL = `${DEFAULT_SERVER_URL}/privacy`;

/** Asks once whether usage data may be sent. Both answers are equally easy; closing counts as no. */
export function AnalyticsConsent() {
  const { consent, isLoaded } = useAnalytics();
  const answer = useRef(false);
  if (!analyticsAvailable || !isLoaded || consent !== null) return null;

  const close = () => setAnalyticsConsent(answer.current);
  const choose = (yes: boolean) => {
    answer.current = yes;
    close();
  };

  return (
    <Sheet title={t("Help improve Carrot Tracker?")} isOpen onClose={close}>
      <View className="gap-3 px-3">
        <Text className="text-base">
          {t(
            "May we see which screens and features you use, for example that a bank was connected or a budget created? The data runs under a random number, stays on our own server and is never sold. Amounts, categories, merchants, banks, account names and your email are never included.",
          )}
        </Text>
        <Text className="text-sm text-muted-foreground">
          {t("You can change this under More at any time.")}
        </Text>
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(PRIVACY_URL)}
          className="min-h-11 justify-center self-start"
        >
          <Text className="text-sm font-semibold text-brand-ink">{t("Privacy")}</Text>
        </Pressable>
        <View className="flex-row gap-3">
          <Button variant="outline" className="flex-1" onPress={() => choose(false)}>
            {t("No, thanks")}
          </Button>
          <Button variant="outline" className="flex-1" onPress={() => choose(true)}>
            {t("Yes, sure")}
          </Button>
        </View>
      </View>
    </Sheet>
  );
}
