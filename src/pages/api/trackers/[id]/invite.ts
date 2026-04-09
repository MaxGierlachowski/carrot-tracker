import type { APIRoute } from "astro";
import { sendTrackerInvitationEmail } from "@/lib/email";

/**
 * Simple in-memory rate limiter for invitation creation.
 * Tracks invitations per tracker in the last hour.
 */
const rateLimitMap = new Map<number, { count: number; resetAt: number }>();
const MAX_INVITES_PER_HOUR = 10;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

/**
 * Validates email format using RFC 5322 compliant regex.
 */
function isValidEmail(email: string): boolean {
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
  return emailRegex.test(email);
}

/**
 * Sends email with retry logic.
 */
async function sendWithRetry(
  sendFn: () => Promise<void>,
  retries = 1,
  delayMs = 1000
): Promise<void> {
  try {
    await sendFn();
  } catch (error) {
    if (retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return sendWithRetry(sendFn, retries - 1, delayMs);
    }
    throw error;
  }
}

/**
 * Checks rate limit for a tracker.
 */
function checkRateLimit(trackerId: number): boolean {
  const now = Date.now();
  const record = rateLimitMap.get(trackerId);

  if (!record || now > record.resetAt) {
    // New window
    rateLimitMap.set(trackerId, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
    return true;
  }

  if (record.count >= MAX_INVITES_PER_HOUR) {
    return false;
  }

  record.count++;
  return true;
}

export const POST: APIRoute = async ({ params, request, locals }) => {
  const { supabase, user } = locals;
  const trackerId = params.id;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!trackerId || isNaN(parseInt(trackerId, 10))) {
    return new Response(JSON.stringify({ error: "Invalid tracker ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const trackerIdNum = parseInt(trackerId, 10);

  // Check rate limit
  if (!checkRateLimit(trackerIdNum)) {
    return new Response(
      JSON.stringify({
        error: "Rate limit exceeded. Maximum 10 invitations per hour.",
      }),
      { status: 429, headers: { "Content-Type": "application/json" } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { email } = body;

  // Validate email format with regex
  if (!email || typeof email !== "string" || !isValidEmail(email)) {
    return new Response(
      JSON.stringify({ error: "Valid email address is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const normalizedEmail = email.toLowerCase().trim();

  // Prevent self-invitation
  if (normalizedEmail === user.email?.toLowerCase()) {
    return new Response(
      JSON.stringify({ error: "Cannot invite yourself" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    // Verify user is owner of the tracker
    const { data: membership, error: membershipError } = await supabase
      .from("tracker_memberships")
      .select("role")
      .eq("tracker_id", trackerIdNum)
      .eq("user_id", user.id)
      .eq("role", "owner")
      .single();

    if (membershipError || !membership) {
      return new Response(
        JSON.stringify({ error: "Only owners can invite members" }),
        {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }
      );
    }



    // Get tracker name for the email
    const { data: tracker, error: trackerError } = await supabase
      .from("trackers")
      .select("name")
      .eq("id", trackerIdNum)
      .single();

    if (trackerError || !tracker) {
      console.error("Error fetching tracker:", trackerError);
      return new Response(
        JSON.stringify({ error: "Tracker not found" }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      );
    }

    // Create invitation
    const { data: invitation, error: invitationError } = await supabase
      .from("tracker_invitations")
      .insert({
        tracker_id: trackerIdNum,
        invited_email: normalizedEmail,
        invited_by_user_id: user.id,
      })
      .select()
      .single();

    if (invitationError) {
      // Check for unique constraint violation (pending invitation already exists)
      if (invitationError.message.includes("unique_pending_invitation")) {
        return new Response(
          JSON.stringify({ error: "An invitation is already pending for this email" }),
          { status: 409, headers: { "Content-Type": "application/json" } }
        );
      }

      console.error("Error creating invitation:", invitationError);
      return new Response(
        JSON.stringify({ error: "Failed to create invitation" }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Send invitation email with retry logic
    // Non-blocking - log errors but don't fail the invitation creation
    try {
      await sendWithRetry(async () => {
        await sendTrackerInvitationEmail({
          to: invitation.invited_email,
          trackerName: tracker.name,
          inviterName: user.user_metadata?.name || user.email?.split("@")[0] || "Someone",
          inviterEmail: user.email || "",
          token: invitation.token,
          expiresAt: invitation.expires_at,
        });
      }, 1, 1000); // 1 retry with 1 second delay
    } catch (emailError) {
      // Log email error but don't fail the invitation creation
      console.error("Failed to send invitation email after retry:", {
        invitationId: invitation.id,
        to: invitation.invited_email,
        error: emailError instanceof Error ? emailError.message : "Unknown error",
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Invitation sent successfully",
        invitation: {
          id: invitation.id,
          email: invitation.invited_email,
          expiresAt: invitation.expires_at,
        },
      }),
      {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error creating invitation:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
