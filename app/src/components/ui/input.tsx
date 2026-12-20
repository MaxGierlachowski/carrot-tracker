import { TextInput, type TextInputProps, View } from "react-native";

import { useColors } from "~/lib/theme";
import { cn } from "~/lib/utils";

import { Text } from "./text";

interface InputProps extends TextInputProps {
  className?: string;
}

/** The web Input: 44px tall, input-coloured border, ring on focus. */
export function Input({ className, ...props }: InputProps) {
  const colors = useColors();
  return (
    <TextInput
      placeholderTextColor={colors["muted-foreground"]}
      className={cn(
        "h-11 rounded-md border border-input bg-card px-3 font-sans text-base text-foreground focus:border-ring",
        props.editable === false && "opacity-50",
        className,
      )}
      {...props}
    />
  );
}

interface FieldProps {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}

/** A label above a control, with an optional hint below, like the web's Field. */
export function Field({ label, hint, children, className }: FieldProps) {
  return (
    <View className={cn("gap-2", className)}>
      <Text variant="label">{label}</Text>
      {children}
      {hint && <Text variant="caption">{hint}</Text>}
    </View>
  );
}
