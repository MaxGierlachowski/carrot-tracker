/** Deleting your own account, the same on the web and in the app. */
import type { ApiClient } from "@/lib/api-client";
import { t } from "@/lib/i18n";
import type { AccountDeletionPreview } from "@/shared/types";

export const loadDeletionPreview = (client: ApiClient) =>
  client.get<AccountDeletionPreview>("/api/account/deletion");

export const deleteAccount = (client: ApiClient, password: string) =>
  client.post("/api/account/deletion", { password });

/** One line per tracker: whether it goes, stays, or gets a new owner. */
export function deletionLines({ deleted, kept }: AccountDeletionPreview): string[] {
  return [
    ...deleted.map((name) => t("{name} is deleted with all its bookings.", { name })),
    ...kept.map(({ name, newOwner }) =>
      newOwner
        ? t("{name} stays, including your bookings. {newOwner} becomes the owner.", {
            name,
            newOwner,
          })
        : t("{name} stays for the other members, including your bookings.", { name }),
    ),
  ];
}
