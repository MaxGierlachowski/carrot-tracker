import { requireUser } from "@/server/auth";
import { createUserPb, getAdminPb } from "@/server/db/pb";
import { badRequest, handle, json, readBody } from "@/server/http";
import { deleteAccount, previewDeletion } from "@/server/services/accountDeletion";
import { clearAuthCookie, clearTrackerCookie } from "@/server/session";
import { deleteAccountBody } from "@/shared/schemas";

/** What happens to the user's trackers when they delete their account. */
export const GET = handle(async ({ locals }) => {
  const user = requireUser(locals);
  return json({ data: await previewDeletion(await getAdminPb(), user.id) });
});

/** Deletes the account. Asks for the password, so an open session is not enough. */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const { password } = await readBody(request, deleteAccountBody);
  try {
    await createUserPb().collection("users").authWithPassword(user.email, password);
  } catch (err) {
    // A 400 and not a 401, which the app takes for an ended session.
    if ((err as { status?: number }).status !== 400) throw err;
    throw badRequest("That password is not right.", "invalid_credentials");
  }

  await deleteAccount(await getAdminPb(), user);
  clearAuthCookie(cookies);
  clearTrackerCookie(cookies);
  return json({ success: true });
});
