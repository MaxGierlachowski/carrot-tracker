import { cva, type VariantProps } from "class-variance-authority";
import * as Haptics from "expo-haptics";
import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, type PressableProps } from "react-native";

import { useColors } from "~/lib/theme";
import { cn } from "~/lib/utils";

import { Icon, type IconColor } from "./icon";
import { Text } from "./text";

/** The web Button's variants and sizes (src/components/ui/button.tsx). */
const buttonVariants = cva("flex-row items-center justify-center gap-2 rounded-md", {
  variants: {
    variant: {
      default: "bg-primary active:opacity-90",
      destructive: "bg-destructive-solid active:opacity-90",
      outline: "border border-input bg-card active:bg-muted",
      secondary: "bg-muted active:bg-border",
      ghost: "active:bg-muted",
    },
    size: {
      default: "h-11 px-4",
      sm: "h-9 px-3",
      lg: "h-12 px-5",
      icon: "size-11",
    },
  },
  defaultVariants: { variant: "default", size: "default" },
});

type Variant = NonNullable<VariantProps<typeof buttonVariants>["variant"]>;

// White on the red fill in both themes, as on the web.
const ink: Record<Variant, { token: IconColor; text: string }> = {
  default: { token: "primary-foreground", text: "text-primary-foreground" },
  destructive: { token: "white", text: "text-white" },
  outline: { token: "foreground", text: "text-foreground" },
  secondary: { token: "foreground", text: "text-foreground" },
  ghost: { token: "foreground", text: "text-foreground" },
};

interface ButtonProps
  extends Omit<PressableProps, "children">, VariantProps<typeof buttonVariants> {
  className?: string;
  icon?: LucideIcon;
  isLoading?: boolean;
  children?: ReactNode;
}

export function Button({
  variant,
  size,
  className,
  icon,
  isLoading = false,
  disabled,
  children,
  onPress,
  ...props
}: ButtonProps) {
  const colors = useColors();
  const color = ink[variant ?? "default"];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || isLoading, busy: isLoading }}
      disabled={disabled || isLoading}
      onPress={(event) => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.(event);
      }}
      className={cn(
        buttonVariants({ variant, size }),
        (disabled || isLoading) && "opacity-50",
        className,
      )}
      {...props}
    >
      {isLoading ? (
        <ActivityIndicator
          size="small"
          color={color.token === "white" ? "#fff" : colors[color.token]}
        />
      ) : (
        icon && <Icon as={icon} color={color.token} />
      )}
      {typeof children === "string" ? (
        <Text variant="label" className={color.text}>
          {children}
        </Text>
      ) : (
        children
      )}
    </Pressable>
  );
}
