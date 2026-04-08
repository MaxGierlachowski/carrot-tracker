import type { APIRoute } from "astro";

/**
 * Token Expiry Cleanup Process:
 *
 * Expired invitations are handled automatically in two ways:
 *
 * 1. Lazy Cleanup (Active):
 *    - When a user attempts to access an expired invitation via this endpoint,
 *      the system detects the expiration and updates the status to "expired"
 *    - See the expiration check logic below
 *
 * 2. Manual/Scheduled Cleanup (Optional):
 *    - For bulk cleanup of old expired invitations, you can run:
 *
 *      ```sql
 *      UPDATE tracker_invitations
 *      SET status = 'expired'
 *      WHERE status = 'pending'
 *        AND expires_at < NOW();
 *      ```
 *
 *    - This can be scheduled as a nightly job or run manually as needed
 *    - Expired invitations can be archived/deleted after a retention period (e.g., 30 days)
 *
 * 3. Database Consideration:
 *    - The expires_at column has a 7-day default (set in migrations)
 *    - The unique_pending_invitation constraint only applies to pending status,
 *      so expired invitations don't block new invites
 */

export const GET: APIRoute = async ({ request, locals, redirect }) => {
	const { supabase, user } = locals;

	// Check authentication
	if (!user) {
		return new Response(
			JSON.stringify({ error: "Authentication required to accept invitation" }),
			{
				status: 401,
				headers: { "Content-Type": "application/json" },
			}
		);
	}

	// Get token from query params
	const url = new URL(request.url);
	const token = url.searchParams.get("token");

	if (!token) {
		return new Response(
			JSON.stringify({ error: "Invitation token is required" }),
			{
				status: 400,
				headers: { "Content-Type": "application/json" },
			}
		);
	}

	try {
		// Lookup invitation by token
		const { data: invitation, error: invitationError } = await supabase
			.from("tracker_invitations")
			.select("*")
			.eq("token", token)
			.single();

		if (invitationError || !invitation) {
			return new Response(
				JSON.stringify({ error: "Invalid invitation token" }),
				{
					status: 400,
					headers: { "Content-Type": "application/json" },
				}
			);
		}

		// Check if invitation is still pending
		if (invitation.status !== "pending") {
			const statusMessage =
				invitation.status === "accepted"
					? "Invitation has already been accepted"
					: invitation.status === "declined"
						? "Invitation has been declined"
						: "Invitation is no longer valid";

			return new Response(
				JSON.stringify({
					error: statusMessage,
					status: invitation.status,
				}),
				{
					status: 409,
					headers: { "Content-Type": "application/json" },
				}
			);
		}

		// Check if invitation has expired
		const now = new Date();
		const expiresAt = new Date(invitation.expires_at);

		if (now > expiresAt) {
			// Update invitation status to expired
			await supabase
				.from("tracker_invitations")
				.update({ status: "expired" })
				.eq("id", invitation.id);

			return new Response(
				JSON.stringify({
					error: "Invitation has expired",
					expiredAt: invitation.expires_at,
				}),
				{
					status: 410,
					headers: { "Content-Type": "application/json" },
				}
			);
		}

		// Verify user's email matches the invited email
		if (user.email?.toLowerCase() !== invitation.invited_email.toLowerCase()) {
			return new Response(
				JSON.stringify({
					error:
						"This invitation was sent to a different email address. Please sign in with the correct account.",
					invitedEmail: invitation.invited_email,
				}),
				{
					status: 403,
					headers: { "Content-Type": "application/json" },
				}
			);
		}

		// Check if user is already a member of the tracker
		const { data: existingMembership } = await supabase
			.from("tracker_memberships")
			.select("id")
			.eq("tracker_id", invitation.tracker_id)
			.eq("user_id", user.id)
			.maybeSingle();

		if (existingMembership) {
			// User is already a member, just update invitation status
			const { error: updateError } = await supabase
				.from("tracker_invitations")
				.update({
					status: "accepted",
					accepted_at: new Date().toISOString(),
				})
				.eq("id", invitation.id);

			if (updateError) {
				console.error("Error updating invitation status:", updateError);
			}

			return redirect(`/dashboard?tracker=${invitation.tracker_id}&message=already-member`);
		}

		// Create tracker membership record
		const { error: membershipError } = await supabase
			.from("tracker_memberships")
			.insert({
				tracker_id: invitation.tracker_id,
				user_id: user.id,
				role: "member",
			});

		if (membershipError) {
			console.error("Error creating membership:", membershipError);
			return new Response(
				JSON.stringify({
					error: "Failed to add you to the tracker. Please try again.",
				}),
				{
					status: 500,
					headers: { "Content-Type": "application/json" },
				}
			);
		}

		// Update invitation status to accepted
		const { error: updateError } = await supabase
			.from("tracker_invitations")
			.update({
				status: "accepted",
				accepted_at: new Date().toISOString(),
			})
			.eq("id", invitation.id);

		if (updateError) {
			console.error("Error updating invitation status:", updateError);
			// Don't fail the request since membership was created successfully
		}

		// Redirect to tracker dashboard with success message
		return redirect(`/dashboard?tracker=${invitation.tracker_id}&message=invitation-accepted`);
	} catch (error) {
		console.error("Error processing invitation confirmation:", error);
		const message = error instanceof Error ? error.message : "Unknown error";
		return new Response(
			JSON.stringify({ error: `Failed to process invitation: ${message}` }),
			{
				status: 500,
				headers: { "Content-Type": "application/json" },
			}
		);
	}
};
