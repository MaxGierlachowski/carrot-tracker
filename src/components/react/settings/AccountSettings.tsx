import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useApi } from "@/hooks/useApi";
import { deleteAccount, deletionLines } from "@/lib/accountDeletion";
import { api, errorMessage } from "@/lib/api-client";
import { t } from "@/lib/i18n";
import type { AccountDeletionPreview } from "@/shared/types";

interface AccountSettingsProps {
  email: string;
}

/** Settings · Your account: who is signed in, and deleting the account. */
export default function AccountSettings({ email }: AccountSettingsProps) {
  const titleId = useId();
  const { data: preview, error: previewError } =
    useApi<AccountDeletionPreview>("/api/account/deletion");
  const [isOpen, setIsOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = () => {
    setPassword("");
    setError(null);
    setIsOpen(true);
  };

  const submit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsDeleting(true);
    setError(null);
    try {
      await deleteAccount(api, password);
      window.location.href = "/";
    } catch (err) {
      setError(errorMessage(err));
      setIsDeleting(false);
    }
  };

  return (
    <section
      aria-labelledby={titleId}
      className="overflow-hidden rounded-xl border-[1.5px] border-[color-mix(in_oklch,var(--expense)_45%,transparent)] bg-card"
    >
      <div className="flex flex-col gap-3 px-5 py-4 text-sm">
        <h2 id={titleId} className="text-base font-semibold text-expense">
          {t("Delete account")}
        </h2>
        <p className="text-muted-foreground">
          {t("Deletes the account {email} for good, with its bank connections and access tokens.", {
            email,
          })}
        </p>
        {previewError && (
          <p role="alert" className="font-medium text-destructive">
            {previewError}
          </p>
        )}
        {preview && (
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {deletionLines(preview).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        <Button variant="destructive" className="sm:self-start" disabled={!preview} onClick={open}>
          {t("Delete account…")}
        </Button>
      </div>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>{t("Delete your account?")}</DialogTitle>
              <DialogDescription>
                {t("This cannot be undone. Enter your password to confirm.")}
              </DialogDescription>
            </DialogHeader>
            <Field id="delete-account-password" label={t("Password")} error={error}>
              <Input
                id="delete-account-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "delete-account-password-hint" : undefined}
              />
            </Field>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsOpen(false)}>
                {t("Cancel")}
              </Button>
              <Button type="submit" variant="destructive" disabled={!password || isDeleting}>
                {isDeleting ? t("Deleting…") : t("Delete account")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
