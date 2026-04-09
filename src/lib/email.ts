import { Resend } from "resend";
import { env } from "./env";

/**
 * Email service using Resend SDK for sending transactional emails.
 * All emails are sent server-side only.
 */

// Initialize Resend client with API key
const resend = new Resend(env.resend.apiKey);

/**
 * Site URL for constructing confirmation links.
 * Uses PUBLIC_SITE_URL env var or falls back to localhost in development.
 */
const siteUrl = import.meta.env.PUBLIC_SITE_URL || process.env.PUBLIC_SITE_URL || "http://localhost:4321";

/**
 * Options for sending an email.
 */
export interface EmailOptions {
	/** Recipient email address */
	to: string;
	/** Email subject line */
	subject: string;
	/** HTML content of the email */
	html: string;
	/** Sender email address (defaults to RESEND_FROM_EMAIL env var or noreply@carrot-tracker.app) */
	from?: string;
}

/**
 * Custom error class for email-related failures.
 */
export class EmailError extends Error {
	constructor(
		message: string,
		public readonly cause?: unknown
	) {
		super(message);
		this.name = "EmailError";
	}
}

/**
 * Sends an email using Resend.
 *
 * @param options - Email options including recipient, subject, and HTML content
 * @throws {EmailError} If the email fails to send
 */
export async function sendEmail(options: EmailOptions): Promise<void> {
	const { to, subject, html, from = env.resend.fromEmail } = options;

	try {
		const { data, error } = await resend.emails.send({
			from,
			to,
			subject,
			html,
		});

		if (error) {
			console.error("Resend API error:", error);
			throw new EmailError(
				`Failed to send email to ${to}: ${error.message}`,
				error
			);
		}

		console.log(`Email sent successfully to ${to}, message ID: ${data?.id}`);
	} catch (error) {
		console.error("Email send error:", { to, subject, error });

		if (error instanceof EmailError) {
			throw error;
		}

		throw new EmailError(
			`Unexpected error sending email to ${to}: ${error instanceof Error ? error.message : "Unknown error"}`,
			error
		);
	}
}

/**
 * Options for sending a tracker invitation email.
 */
export interface TrackerInvitationEmailOptions {
	/** Recipient email address */
	to: string;
	/** Name of the tracker being invited to */
	trackerName: string;
	/** Name of the user sending the invitation */
	inviterName: string;
	/** Email of the user sending the invitation */
	inviterEmail: string;
	/** Invitation token for the confirmation link */
	token: string;
	/** Expiration date of the invitation */
	expiresAt: string;
}

/**
 * Generates the HTML email template for tracker invitations.
 *
 * @param options - Invitation details for the email template
 * @returns HTML string for the email body
 */
function generateInvitationEmailTemplate(options: TrackerInvitationEmailOptions): string {
	const { trackerName, inviterName, inviterEmail, token, expiresAt } = options;
	const confirmationUrl = `${siteUrl}/api/invitations/confirm?token=${token}`;
	const expirationDate = new Date(expiresAt).toLocaleDateString("en-US", {
		month: "long",
		day: "numeric",
		year: "numeric",
	});

	return `
<!DOCTYPE html>
<html>
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>Tracker Invitation</title>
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
			<h2>You've Been Invited!</h2>
			<p>Hi there,</p>
			<p><strong>${inviterName}</strong> (${inviterEmail}) has invited you to join the tracker <strong>${trackerName}</strong> on Carrot Tracker.</p>
			<p>Click the button below to accept the invitation and start collaborating:</p>
			<center>
				<a href="${confirmationUrl}" class="button">Accept Invitation</a>
			</center>
			<p style="margin-top: 24px;">Or copy and paste this link into your browser:</p>
			<p style="word-break: break-all; color: #6b7280; font-size: 14px;">${confirmationUrl}</p>
			<div class="expiration">
				<strong>⏰ Expires on ${expirationDate}</strong><br>
				This invitation will expire in 7 days. Don't miss out!
			</div>
		</div>
		<div class="footer">
			<p>If you didn't expect this invitation, you can safely ignore this email.</p>
			<p>Carrot Tracker - Personal Finance Made Simple</p>
		</div>
	</div>
</body>
</html>
	`.trim();
}

/**
 * Sends a tracker invitation email with confirmation link.
 *
 * @param options - Invitation email options including tracker details and token
 * @throws {EmailError} If the email fails to send
 */
export async function sendTrackerInvitationEmail(
	options: TrackerInvitationEmailOptions
): Promise<void> {
	const { to, trackerName, inviterName } = options;

	const subject = `You've been invited to join ${trackerName} on Carrot Tracker`;
	const html = generateInvitationEmailTemplate(options);

	await sendEmail({ to, subject, html });
	console.log(`Tracker invitation email sent to ${to} for tracker "${trackerName}" by ${inviterName}`);
}
