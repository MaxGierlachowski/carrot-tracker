import { requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import { finishConnection } from "@/server/services/banking/finishConnection";
import { completeBankBody } from "@/shared/schemas";

/** The native app finishes a bank connection with what the bank sent back. */
export const POST = handle(async ({ request, locals }) => {
  const user = requireUser(locals);
  const answer = await readBody(request, completeBankBody);
  const result = await finishConnection(await getAdminPb(), user.id, {
    state: answer.state,
    code: answer.code ?? null,
    error: answer.error ?? null,
  });
  return json({ data: result });
});
