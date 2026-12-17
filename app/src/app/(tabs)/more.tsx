import Constants from "expo-constants";
import { type Href, router } from "expo-router";
import {
  Bot,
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

interface Entry {
  icon: LucideIcon;
  label: string;
  description: string;
  href: Href;
  ownerOnly?: boolean;
}

// The web's sidebar and settings sections, in the same order.
const groups: { title: string; entries: Entry[] }[] = [
  {
    title: "Money",
    entries: [
      {
        icon: Repeat,
        label: "Recurring",
        description: "Subscriptions and regular payments",
        href: "/recurring",
      },
      { icon: Plane, label: "Trips", description: "What each journey cost", href: "/trips" },
      {
        icon: FileUp,
        label: "Import statement",
        description: "Add bookings from a CSV file",
        href: "/import",
      },
      {
        icon: Landmark,
        label: "Bank sync",
        description: "Connected banks and accounts",
        href: "/bank",
      },
    ],
  },
  {
    title: "Settings",
    entries: [
      {
        icon: Users,
        label: "Tracker and members",
        description: "Who has access, invitations",
        href: "/settings/tracker",
      },
      {
        icon: Wallet,
        label: "Accounts",
        description: "Where bookings are kept",
        href: "/settings/accounts",
      },
      {
        icon: Sparkles,
        label: "AI categorization",
        description: "Provider, model and learned rules",
        href: "/settings/ai",
        ownerOnly: true,
      },
      {
        icon: Bot,
        label: "Connect Claude",
        description: "Tokens for the MCP connector",
        href: "/settings/claude",
      },
      {
        icon: ShieldAlert,
        label: "Admin and data",
        description: "Merchant logos, deleting data",
        href: "/settings/admin",
        ownerOnly: true,
      },
    ],
  },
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
                  <Fragment key={entry.label}>
                    {index > 0 && <Divider />}
                    <ListRow
                      icon={entry.icon}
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
