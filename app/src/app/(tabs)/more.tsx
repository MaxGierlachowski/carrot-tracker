import { setLanguagePreference, useLanguagePreference } from "~/lib/languagePreference";
import { languageOptions, type Message, msg, t } from "@/lib/i18n";
import Constants from "expo-constants";
import { type Href, router } from "expo-router";
import {
  Bot,
  ChartColumn,
  CircleUserRound,
  House,
  List,
  PiggyBank,
  ExternalLink,
  FileUp,
  Landmark,
  LogOut,
  MessageCircle,
  Plane,
  Repeat,
  ShieldAlert,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { Fragment, useEffect, useState } from "react";
import { Linking, View } from "react-native";

import {
  dataScreens,
  mainScreens,
  type ScreenKey,
  screens,
  settingsScreens,
  tabScreens,
} from "@/lib/navigation";
import type { ThemePreference } from "@/lib/theme";

import { Divider, ListRow } from "~/components/ListRow";
import { Screen } from "~/components/Screen";
import { SwitchRow } from "~/components/SwitchRow";
import { TrackerBar } from "~/components/TrackerBar";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Icon } from "~/components/ui/icon";
import { Segmented } from "~/components/ui/segmented";
import { Text } from "~/components/ui/text";
import { analyticsAvailable, setAnalyticsConsent, useAnalytics } from "~/lib/analytics";
import { useCurrentTracker, useHasSupport } from "~/lib/queries";
import { session, useSession } from "~/lib/session";
import { restoreThemePreference, setThemePreference } from "~/lib/themePreference";

const themeOptions: { value: ThemePreference; label: Message }[] = [
  { value: "system", label: msg("System") },
  { value: "light", label: msg("Light") },
  { value: "dark", label: msg("Dark") },
];

const icons: Record<ScreenKey, LucideIcon> = {
  overview: House,
  transactions: List,
  statistics: ChartColumn,
  recurring: Repeat,
  trips: Plane,
  budgets: PiggyBank,
  import: FileUp,
  bank: Landmark,
  general: Users,
  members: Users,
  accounts: Wallet,
  ai: Sparkles,
  mcp: Bot,
  admin: ShieldAlert,
  account: CircleUserRound,
  support: MessageCircle,
};

interface Entry {
  key: ScreenKey;
  labels: Message[];
  description: Message;
  href: Href;
  ownerOnly?: boolean;
}

/** One row per app route; screens the app shows together (general, members) share it. */
function entries(keys: ScreenKey[]): Entry[] {
  const rows: Entry[] = [];
  for (const key of keys) {
    const screen = screens[key];
    const same = rows.find((r) => r.href === screen.app);
    if (same) same.labels.push(screen.label);
    else rows.push({ key, ...screen, labels: [screen.label], href: screen.app as Href });
  }
  return rows;
}

// The web's sidebar and settings sections, in the same order, without the tabs.
const groups = [
  {
    title: msg("Money"),
    entries: entries([...mainScreens, ...dataScreens].filter((k) => !tabScreens.includes(k))),
  },
  { title: msg("Settings"), entries: entries(settingsScreens.filter((k) => k !== "bank")) },
  { title: msg("Help"), entries: entries(["support"]) },
];

/** Every page without a tab of its own, the settings, appearance and the account. */
export default function More() {
  const { user, serverUrl } = useSession();
  const isDemo = session.isDemo();
  const { isOwner } = useCurrentTracker();
  const { data: hasSupport = false } = useHasSupport();
  const language = useLanguagePreference();
  const { consent } = useAnalytics();
  const [theme, setTheme] = useState<ThemePreference>("system");

  useEffect(() => {
    restoreThemePreference().then(setTheme);
  }, []);

  return (
    <Screen top={<TrackerBar />} title={t("More")}>
      <View className="gap-4 px-4">
        <Card className="gap-1 p-4">
          <Text className="text-base font-semibold">{user?.name || t("Signed in")}</Text>
          <Text className="text-sm text-muted-foreground">
            {isDemo ? t("Sample data. Nothing you do here leaves this device.") : user?.email}
          </Text>
        </Card>

        {groups
          .filter((group) => hasSupport || group.entries[0]?.key !== "support")
          .map((group) => (
            <View key={t(group.title)} className="gap-2">
              <Text variant="overline" className="px-1" accessibilityRole="header">
                {t(group.title)}
              </Text>
              <Card className="overflow-hidden">
                {group.entries
                  .filter((entry) => isOwner || !entry.ownerOnly)
                  .map((entry, index) => (
                    <Fragment key={entry.key}>
                      {index > 0 && <Divider />}
                      <ListRow
                        icon={icons[entry.key]}
                        label={entry.labels.map((label) => t(label)).join(" · ")}
                        description={t(entry.description)}
                        onPress={() => router.push(entry.href)}
                      />
                    </Fragment>
                  ))}
              </Card>
            </View>
          ))}

        <Card className="gap-3 p-4">
          <Text variant="label">{t("Appearance")}</Text>
          <Segmented
            label={t("Appearance")}
            value={theme}
            options={themeOptions}
            onChange={(next) => {
              setTheme(next);
              setThemePreference(next);
            }}
          />
          <Text variant="label">{t("Language")}</Text>
          <Segmented
            label={t("Language")}
            value={language}
            options={languageOptions}
            onChange={setLanguagePreference}
          />
        </Card>

        {analyticsAvailable && (
          <Card className="p-4">
            <SwitchRow
              label={t("Share usage data")}
              hint={t("Helps improve Carrot Tracker. Never amounts, names or banks.")}
              value={consent === true}
              onChange={setAnalyticsConsent}
            />
          </Card>
        )}

        {!isDemo && (
          <Card className="overflow-hidden">
            <ListRow
              icon={ExternalLink}
              label={t("Open the web app")}
              description={serverUrl}
              trailing={<Icon as={ExternalLink} color="muted-foreground" size={18} />}
              onPress={() => Linking.openURL(`${serverUrl}/dashboard`)}
            />
          </Card>
        )}

        <Button variant="outline" icon={LogOut} onPress={() => session.signOut()}>
          {isDemo ? t("End demo") : t("Sign out")}
        </Button>

        <Text variant="caption" className="text-center">
          Carrot Tracker {Constants.expoConfig?.version}
        </Text>
      </View>
    </Screen>
  );
}
