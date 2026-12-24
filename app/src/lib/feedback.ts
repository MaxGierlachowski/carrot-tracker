/**
 * Short confirmations and questions, the app's version of the web's toasts and
 * confirm dialogs.
 */
import { t } from "@/lib/i18n";
import { Alert, Platform, ToastAndroid } from "react-native";

import { errorMessage } from "@/lib/api-client";

/** A passing note: a toast on Android, a small alert elsewhere. */
export function notify(message: string) {
  if (Platform.OS === "android") ToastAndroid.show(message, ToastAndroid.LONG);
  else Alert.alert(message);
}

export function notifyError(error: unknown, fallback?: string) {
  Alert.alert(t("Something went wrong"), errorMessage(error, fallback));
}

interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  isDestructive?: boolean;
}

/** Resolves true when the user taps the confirm button. */
export function confirm({
  title,
  message,
  confirmLabel,
  cancelLabel = t("Cancel"),
  isDestructive,
}: ConfirmOptions) {
  return new Promise<boolean>((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: cancelLabel, style: "cancel", onPress: () => resolve(false) },
        {
          text: confirmLabel,
          style: isDestructive ? "destructive" : "default",
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
