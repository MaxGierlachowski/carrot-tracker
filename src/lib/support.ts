/** The support chat, the same on the web and in the app. */
import type { ApiClient } from "@/lib/api-client";
import { msg } from "@/lib/i18n";
import type { SupportMessage } from "@/shared/types";

/** The open chat asks for answers this often. */
export const supportPollMs = 6000;

/** The server's limit, see supportMessageBody. */
export const supportMaxLength = 4000;

export const supportIntro = msg("People answer here, usually within a day. We also email you.");
export const supportGreeting = msg(
  "Hi! How can we help? Tell us what is missing or what bothers you, too.",
);

export const sendSupportMessage = (client: ApiClient, text: string) =>
  client.post<SupportMessage[]>("/api/support/messages", { text: text.trim() });
