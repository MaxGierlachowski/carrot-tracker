/** Creating an account, the same on the web and in the app. */
import type { ApiClient } from "@/lib/api-client";
import { msg, t } from "@/lib/i18n";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type SignUpField = "email" | "password" | "repeat";

/** What to fix before the account can be requested, or null. */
export function signUpProblem(
  email: string,
  password: string,
  repeat: string,
): { field: SignUpField; message: string } | null {
  if (!emailPattern.test(email))
    return { field: "email", message: t("Enter a valid email address.") };
  if (password.length < 8) return { field: "password", message: t("Use at least 8 characters.") };
  if (password !== repeat) return { field: "repeat", message: t("The passwords do not match.") };
  return null;
}

/** Asks for the account; the server answers the same whether or not the address had one. */
export const signUp = (client: ApiClient, email: string, password: string) =>
  client.post("/api/auth/signup", { email, password, passwordConfirm: password });

export const checkEmailMessage = msg(
  "If an account can be created for {email}, a verification link is on its way. Open it, then sign in here.",
);
