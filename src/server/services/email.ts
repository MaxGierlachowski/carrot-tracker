/**
 * Transactional email through Resend. Server-side only.
 *
 * Without RESEND_API_KEY nothing can be sent: in production that is an error,
 * in development the message is logged and skipped so invitations can still
 * be exercised locally.
 */
import { Resend } from "resend";

import { formatDate } from "@/lib/format";
import { getLanguage, t } from "@/lib/i18n";

import { env } from "../env";

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  /** Defaults to RESEND_FROM_EMAIL. */
  from?: string;
}

export class EmailError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "EmailError";
  }
}

let client: Resend | null = null;

const isProduction = process.env.NODE_ENV === "production";

/** Escapes text for interpolation into HTML, attribute values included. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** A subject line is plain text, but must not smuggle in extra header lines. */
const oneLine = (value: string): string => value.replace(/[\r\n]+/g, " ").trim();

/** @throws {EmailError} If the email fails to send. */
export async function sendEmail(options: EmailOptions): Promise<void> {
  const { to, subject, html, from = env.RESEND_FROM_EMAIL } = options;

  if (!env.RESEND_API_KEY) {
    if (isProduction) throw new EmailError("Email is not configured (RESEND_API_KEY is unset)");
    console.warn(`[email] RESEND_API_KEY unset; not sending "${subject}" to ${to}`);
    return;
  }
  client ??= new Resend(env.RESEND_API_KEY);

  let failure: { message: string } | null;
  try {
    ({ error: failure } = await client.emails.send({ from, to, subject: oneLine(subject), html }));
  } catch (err) {
    console.error("[email] send failed:", { to, subject, err });
    const reason = err instanceof Error ? err.message : "Unknown error";
    throw new EmailError(`Unexpected error sending email to ${to}: ${reason}`, err);
  }
  if (failure) {
    console.error("[email] Resend rejected the message:", { to, subject, failure });
    throw new EmailError(`Failed to send email to ${to}: ${failure.message}`, failure);
  }
}

export interface TrackerInvitationEmailOptions {
  to: string;
  /** Name of the tracker being invited to. */
  trackerName: string;
  /** Name of the user sending the invitation. */
  inviterName: string;
  inviterEmail: string;
  /** Invitation token for the confirmation link. */
  token: string;
  expiresAt: string;
}

/**
 * The invitation email body. Every user-chosen value -- the tracker's and the
 * inviter's names in particular -- is escaped: they are free text, and
 * unescaped they would let a tracker owner inject markup or links into mail
 * sent under the app's name.
 */
export function invitationEmailHtml(options: TrackerInvitationEmailOptions): string {
  const confirmationUrl = escapeHtml(
    `${env.PUBLIC_SITE_URL}/api/invitations/confirm?token=${encodeURIComponent(options.token)}`,
  );
  const trackerName = escapeHtml(options.trackerName);
  const inviterName = escapeHtml(options.inviterName);
  const inviterEmail = escapeHtml(options.inviterEmail);
  const expirationDate = formatDate(options.expiresAt, "long");

  return `
<!DOCTYPE html>
<html lang="${getLanguage()}">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>${t("Tracker Invitation")}</title>
	<style>
		body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
		.container { background: #f9fafb; border-radius: 8px; padding: 32px; }
		.header { text-align: center; margin-bottom: 24px; }
		.logo { font-size: 24px; font-weight: bold; color: #f97316; }
		.content { background: white; border-radius: 8px; padding: 24px; margin-bottom: 24px; }
		.button { display: inline-block; background: #f97316; color: white; text-decoration: none; padding: 14px 28px; border-radius: 6px; font-weight: 600; margin: 16px 0; }
		.button:hover { background: #ea580c; }
		.footer { text-align: center; font-size: 14px; color: #6b7280; }
		.expiration { background: #fef3c7; border-left: 4px solid #f59e0b; padding: 12px 16px; margin-top: 20px; border-radius: 4px; }
	</style>
</head>
<body>
	<div class="container">
		<div class="header">
			<div class="logo">🥕 Carrot Tracker</div>
		</div>
		<div class="content">
			<h2>${t("You've been invited!")}</h2>
			<p>${t("Hi there,")}</p>
			<p>${t("{inviter} ({email}) has invited you to join the tracker {tracker} on Carrot Tracker.", {
        inviter: `<strong>${inviterName}</strong>`,
        email: inviterEmail,
        tracker: `<strong>${trackerName}</strong>`,
      })}</p>
			<p>${t("Click the button below to accept the invitation and start collaborating:")}</p>
			<center>
				<a href="${confirmationUrl}" class="button">${t("Accept invitation")}</a>
			</center>
			<p style="margin-top: 24px;">${t("Or copy and paste this link into your browser:")}</p>
			<p style="word-break: break-all; color: #6b7280; font-size: 14px;">${confirmationUrl}</p>
			<div class="expiration">
				<strong>⏰ ${t("Expires on {date}", { date: expirationDate })}</strong><br>
				${t("This invitation will expire in 7 days. Don't miss out!")}
			</div>
		</div>
		<div class="footer">
			<p>${t("If you didn't expect this invitation, you can safely ignore this email.")}</p>
			<p>Carrot Tracker - ${t("Personal finance made simple")}</p>
		</div>
	</div>
</body>
</html>
	`.trim();
}

/** @throws {EmailError} If the email fails to send. */
export async function sendTrackerInvitationEmail(
  options: TrackerInvitationEmailOptions,
): Promise<void> {
  await sendEmail({
    to: options.to,
    subject: t("You've been invited to join {tracker} on Carrot Tracker", {
      tracker: options.trackerName,
    }),
    html: invitationEmailHtml(options),
  });
}

/** Tells someone that support answered. The answer itself stays in the app. */
export async function sendSupportReplyEmail(to: string): Promise<void> {
  const chatUrl = escapeHtml(`${env.PUBLIC_SITE_URL}/dashboard/support`);
  await sendEmail({
    to,
    subject: t("New reply from Carrot Tracker support"),
    html: `
<p>${t("Hi there,")}</p>
<p>${t("We answered your message. You can read the reply under Support in Carrot Tracker.")}</p>
<p><a href="${chatUrl}">${t("Open the support chat")}</a></p>
    `.trim(),
  });
}
