import type { LucideIcon, LucideProps } from "lucide-react-native";

import type { ColorToken } from "@/lib/design/tokens";

import { useColors } from "~/lib/theme";

export type IconColor = ColorToken | "white";

interface IconProps extends Omit<LucideProps, "color"> {
  as: LucideIcon;
  /** A design token, as on the web (`text-muted-foreground` is `muted-foreground`). */
  color?: IconColor;
}

/** Lucide icons, the same set as the web app, coloured by token. */
export function Icon({ as: Component, color = "foreground", size = 18, ...props }: IconProps) {
  const colors = useColors();
  return (
    <Component
      color={color === "white" ? "#ffffff" : colors[color]}
      size={size}
      strokeWidth={2}
      {...props}
    />
  );
}
