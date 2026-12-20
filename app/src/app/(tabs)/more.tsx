import Constants from "expo-constants";
import { type Href, router } from "expo-router";
import {
  Bot,
  ChartColumn,
  House,
  List,
  PiggyBank,
  ExternalLink,
  FileUp,
  Landmark,
  LogOut,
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
import { TrackerBar } from "~/components/TrackerBar";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Icon } from "~/components/ui/icon";
import { Segmented } from "~/components/ui/segmented";
import { Text } from "~/components/ui/text";
import { useCurrentTracker } from "~/lib/queries";
import { session, useSession } from "~/lib/session";
import { restoreThemePreference, setThemePreference } from "~/lib/themePreference";

const themeOptions: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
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
};

interface Entry {
  key: ScreenKey;
  label: string;
  description: string;
  href: Href;
  ownerOnly?: boolean;
}

/** One row per app route; screens the app shows together (general, members) share it. */
function entries(keys: ScreenKey[]): Entry[] {
  const rows: Entry[] = [];
  for (const key of keys) {
    const screen = screens[key];
    const same = rows.find((r) => r.href === screen.app);
    if (same) same.label = `${same.label} and ${screen.label.toLowerCase()}`;
    else rows.push({ key, ...screen, href: screen.app as Href });
  }
  return rows;
}

// The web's sidebar and settings sections, in the same order, without the tabs.
const groups = [
  {
    title: "Money",
    entries: entries([...mainScreens, ...dataScreens].filter((k) => !tabScreens.includes(k))),
  },
  { title: "Settings", entries: entries(settingsScreens.filter((k) => k !== "bank")) },
];

/** Every page without a tab of its own, the settings, appearance and the account. */
export default function More() {
  const { user, serverUrl } = useSession();
  const { isOwner } = useCurrentTracker();
  const [theme, setTheme] = useState<ThemePreference>("system");

  useEffect(() => {
    restoreThemePreference().then(setTheme);
  }, []);

  return (
    <Screen top={<TrackerBar />} title="More">
      <View className="gap-4 px-4">
        <Card className="gap-1 p-4">
          <Text className="text-base font-semibold">{user?.name || "Signed in"}</Text>
          {user?.email && <Text className="text-sm text-muted-foreground">{user.email}</Text>}
        </Card>

        {groups.map((group) => (
          <View key={group.title} className="gap-2">
            <Text variant="overline" className="px-1" accessibilityRole="header">
              {group.title}
            </Text>
            <Card className="overflow-hidden">
              {group.entries
                .filter((entry) => isOwner || !entry.ownerOnly)
                .map((entry, index) => (
                  <Fragment key={entry.key}>
                    {index > 0 && <Divider />}
                    <ListRow
                      icon={icons[entry.key]}
                      label={entry.label}
                      description={entry.description}
                      onPress={() => router.push(entry.href)}
                    />
                  </Fragment>
                ))}
            </Card>
          </View>
        ))}

        <Card className="gap-3 p-4">
          <Text variant="label">Appearance</Text>
          <Segmented
            label="Appearance"
            value={theme}
            options={themeOptions}
            onChange={(next) => {
              setTheme(next);
              setThemePreference(next);
            }}
          />
        </Card>

        <Card className="overflow-hidden">
          <ListRow
            icon={ExternalLink}
            label="Open the web app"
            description={serverUrl}
            trailing={<Icon as={ExternalLink} color="muted-foreground" size={18} />}
            onPress={() => Linking.openURL(`${serverUrl}/dashboard`)}
          />
        </Card>

        <Button variant="outline" icon={LogOut} onPress={() => session.signOut()}>
          Sign out
        </Button>

        <Text variant="caption" className="text-center">
          Carrot Tracker {Constants.expoConfig?.version}
        </Text>
      </View>
    </Screen>
  );
}
