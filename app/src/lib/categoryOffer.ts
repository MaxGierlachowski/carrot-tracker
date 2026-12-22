import { t } from "@/lib/i18n";
import { Alert } from "react-native";

import { similarOffer } from "@/lib/categoryActions";

import { api } from "./api";
import { notify, notifyError } from "./feedback";
import { invalidateMoney } from "./queryClient";

/** After a category change: offers to file the merchant's other open bookings too, as the web does. */
export async function offerSimilar(transactionId: string) {
  try {
    const offer = await similarOffer(api, transactionId);
    if (!offer) return;
    Alert.alert(offer.title, offer.description, [
      { text: t("Not now"), style: "cancel" },
      {
        text: offer.actionLabel,
        onPress: () =>
          offer
            .apply()
            .then((message) => {
              invalidateMoney();
              notify(message);
            })
            .catch((err) => notifyError(err, t("Could not apply the category"))),
      },
    ]);
  } catch {
    // The offer is a convenience; the change itself already succeeded.
  }
}
