import { requireUser } from "@/server/auth";
import { handle, json, readBody } from "@/server/http";
import { listMessages, sendMessage } from "@/server/services/support";
import { supportMessageBody } from "@/shared/schemas";

/** The signed-in user's chat with support, across all their trackers. */
export const GET = handle(async ({ locals }) =>
  json({ data: await listMessages(requireUser(locals)) }),
);

/** Sends a message and answers with the whole chat. */
export const POST = handle(async ({ request, locals }) => {
  const user = requireUser(locals);
  const { text } = await readBody(request, supportMessageBody);
  return json({ data: await sendMessage(user, text) }, 201);
});
