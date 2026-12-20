import type { LucideIcon } from "lucide-react-native";
import { View } from "react-native";

import { type Tone, tones } from "@/lib/design/variants";

import { cn } from "~/lib/utils";

import { Icon } from "./ui/icon";

interface IconTileProps {
  icon: LucideIcon;
  tone?: Tone;
  size?: "md" | "lg";
  className?: string;
}

/** The web's IconTile: a tinted square holding an icon, in the same tones. */
export function IconTile({ icon, tone = "neutral", size = "md", className }: IconTileProps) {
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      className={cn(
        "items-center justify-center",
        size === "md" ? "size-9 rounded-lg" : "size-12 rounded-xl",
        tones[tone].surface,
        className,
      )}
    >
      <Icon as={icon} color={tones[tone].inkToken} size={size === "md" ? 18 : 22} />
    </View>
  );
}
