import { t } from "@/lib/i18n";
import { NativeTabs } from "expo-router/native-tabs";
import { View } from "react-native";

import { screens } from "@/lib/navigation";

import { UpdateBanner, useUpdateBannerSpace } from "~/components/UpdateBanner";
import { useColors } from "~/lib/theme";

/**
 * The web's mobile navigation as system tabs (Material 3 on Android, native on
 * iOS). Adding a transaction is the floating button on Overview and Transactions.
 */
export default function TabsLayout() {
  const colors = useColors();
  const content = { backgroundColor: colors.background, paddingBottom: useUpdateBannerSpace() };
  return (
    <View style={{ flex: 1 }}>
      <NativeTabs
        backgroundColor={colors.card}
        tintColor={colors.foreground}
        iconColor={{ default: colors["muted-foreground"], selected: colors["brand-ink"] }}
        indicatorColor={colors["brand-soft"]}
        rippleColor={colors.muted}
        labelStyle={{
          default: { color: colors["muted-foreground"] },
          selected: { color: colors.foreground },
        }}
        labelVisibilityMode="labeled"
      >
        <NativeTabs.Trigger name="index" contentStyle={content}>
          <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} md="home" />
          <NativeTabs.Trigger.Label>{t(screens.overview.label)}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="transactions" contentStyle={content}>
          <NativeTabs.Trigger.Icon sf="list.bullet" md="receipt_long" />
          <NativeTabs.Trigger.Label>{t(screens.transactions.label)}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="statistics" contentStyle={content}>
          <NativeTabs.Trigger.Icon sf="chart.bar" md="bar_chart" />
          <NativeTabs.Trigger.Label>{t(screens.statistics.label)}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="more" contentStyle={content}>
          <NativeTabs.Trigger.Icon sf="line.3.horizontal" md="menu" />
          <NativeTabs.Trigger.Label>{t("More")}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
      <UpdateBanner />
    </View>
  );
}
