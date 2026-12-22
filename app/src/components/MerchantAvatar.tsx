import { t } from "@/lib/i18n";
import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";

import { oklchToHex } from "@/lib/design/color";
import { merchantColor, merchantInitials } from "@/lib/merchantAvatar";

import { Text } from "./ui/text";

interface MerchantAvatarProps {
  name: string;
  logoUrl?: string | null;
}

/** The merchant's logo, else its initials on the colour the web gives the same name. */
export function MerchantAvatar({ name, logoUrl }: MerchantAvatarProps) {
  const [hasFailed, setHasFailed] = useState(false);
  if (logoUrl && !hasFailed) {
    return (
      <View className="size-9 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-1">
        <Image
          source={logoUrl}
          style={{ width: "100%", height: "100%" }}
          contentFit="contain"
          accessibilityLabel={t("{name} logo", { name })}
          onError={() => setHasFailed(true)}
        />
      </View>
    );
  }
  return (
    <View
      className="size-9 items-center justify-center rounded-lg"
      style={{ backgroundColor: oklchToHex(merchantColor(name)) }}
      importantForAccessibility="no-hide-descendants"
    >
      <Text className="text-xs font-semibold text-white">{merchantInitials(name)}</Text>
    </View>
  );
}
