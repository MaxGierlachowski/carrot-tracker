import { t } from "@/lib/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";

import { Text } from "~/components/ui/text";
import { completeBankLink, describeOutcome } from "~/lib/bankLink";
import { notify, notifyError } from "~/lib/feedback";
import { useColors } from "~/lib/theme";

const leave = () => (router.canGoBack() ? router.back() : router.replace("/bank"));

/** Where the bank's answer lands when it opens the app as a link. */
export default function BankCallback() {
  const { state, code, error } = useLocalSearchParams<{
    state?: string;
    code?: string;
    error?: string;
  }>();
  const queryClient = useQueryClient();
  const colors = useColors();

  useEffect(() => {
    if (!state) {
      leave();
      return;
    }
    completeBankLink({ state, code, error })
      .then((outcome) => notify(describeOutcome(outcome)))
      .catch((err) => notifyError(err))
      .finally(() => {
        queryClient.invalidateQueries({ queryKey: ["bank-connections"] });
        leave();
      });
  }, [state, code, error, queryClient]);

  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background">
      <ActivityIndicator color={colors.brand} />
      <Text className="text-sm text-muted-foreground">{t("Finishing the bank connection…")}</Text>
    </View>
  );
}
