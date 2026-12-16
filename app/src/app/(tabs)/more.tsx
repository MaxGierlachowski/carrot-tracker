import Constants from "expo-constants";
import { router } from "expo-router";
import { ChevronRight, ExternalLink, LogOut, Repeat } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";

import type { ThemePreference } from "@/lib/theme";

import { IconTile } from "~/components/IconTile";
import { Screen } from "~/components/Screen";
import { TrackerBar } from "~/components/TrackerBar";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Icon } from "~/components/ui/icon";
import { Segmented } from "~/components/ui/segmented";
import { Text } from "~/components/ui/text";
import { session, useSession } from "~/lib/session";
import { restoreThemePreference, setThemePreference } from "~/lib/themePreference";

const themeOptions: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

interface RowProps {
  icon: LucideIcon;
  label: string;
  description: string;
  onPress: () => void;
  trailing?: LucideIcon;
}

function Row({ icon, label, description, onPress, trailing = ChevronRight }: RowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="flex-row items-center gap-3 px-4 py-3 active:bg-muted"
    >
      <IconTile icon={icon} />
      <View className="flex-1">
        <Text className="text-base font-medium">{label}</Text>
        <Text variant="caption">{description}</Text>
      </View>
      <Icon as={trailing} color="muted-foreground" size={18} />
    </Pressable>
  );
}

/** Account, appearance and the pages that have no tab of their own. */
export default function More() {
  const { user, serverUrl } = useSession();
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

        <Card className="overflow-hidden">
          <Row
            icon={Repeat}
            label="Recurring"
            description="Subscriptions and regular payments"
            onPress={() => router.push("/recurring")}
          />
          <View className="h-px bg-border" />
          <Row
            icon={ExternalLink}
            label="Open the web app"
            description="Import statements, bank sync, settings"
            trailing={ExternalLink}
            onPress={() => Linking.openURL(`${serverUrl}/dashboard`)}
          />
        </Card>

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

        <Button variant="outline" icon={LogOut} onPress={() => session.signOut()}>
          Sign out
        </Button>

        <Text variant="caption" className="text-center">
          Carrot Tracker {Constants.expoConfig?.version} · {serverUrl}
        </Text>
      </View>
    </Screen>
  );
}
