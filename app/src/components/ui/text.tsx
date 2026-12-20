import { cva, type VariantProps } from "class-variance-authority";
import { Text as RNText, type TextProps as RNTextProps } from "react-native";

import { cn } from "~/lib/utils";

/** The web's type ramp: page title, section title, body, label and muted caption. */
const textVariants = cva("font-sans text-foreground", {
  variants: {
    variant: {
      title: "text-[32px] leading-[38px] font-bold tracking-[-0.5px]",
      heading: "text-xl leading-7 font-semibold",
      body: "text-base leading-6",
      label: "text-sm leading-5 font-medium",
      caption: "text-xs leading-4 text-muted-foreground",
      overline: "text-xs leading-4 font-medium tracking-[0.6px] text-muted-foreground uppercase",
    },
  },
  defaultVariants: { variant: "body" },
});

export interface TextProps extends RNTextProps, VariantProps<typeof textVariants> {
  className?: string;
}

export function Text({ variant, className, accessibilityRole, ...props }: TextProps) {
  const isHeading = variant === "title" || variant === "heading";
  return (
    <RNText
      accessibilityRole={accessibilityRole ?? (isHeading ? "header" : undefined)}
      className={cn(textVariants({ variant }), className)}
      {...props}
    />
  );
}
