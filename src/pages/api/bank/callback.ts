import { getAdminPb } from "@/server/db/pb";
import { handle } from "@/server/http";
import {
  APP_RETURN_URL,
  APP_STATE_PREFIX,
  finishConnection,
} from "@/server/services/banking/finishConnection";

const SETTINGS = "/dashboard/settings?tab=integrations";

/**
 * Where the bank sends the user back after they approve (or refuse) access.
 *
 * A connection started in the native app is handed on to the app untouched:
 * the app finishes it with its own session through /api/bank/complete. A web
 * connection is finished here, as the signed-in browser user.
 */
export const GET = handle(async ({ url, locals, redirect }) => {
  const state = url.searchParams.get("state") ?? "";
  if (state.startsWith(APP_STATE_PREFIX)) {
    return new Response(null, { status: 302, headers: { Location: APP_RETURN_URL + url.search } });
  }
  if (!locals.user) return redirect(`/?returnTo=${encodeURIComponent(url.pathname + url.search)}`);

  const { outcome, connectionId } = await finishConnection(await getAdminPb(), locals.user.id, {
    state,
    code: url.searchParams.get("code"),
    error: url.searchParams.get("error"),
  });
  const connection = outcome === "connected" ? `&connection=${connectionId}` : "";
  return redirect(`${SETTINGS}&bank=${outcome}${connection}`);
});
