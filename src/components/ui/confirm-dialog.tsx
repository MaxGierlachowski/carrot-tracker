import { t } from "@/lib/i18n";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Label for the confirming button. */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the action as destructive. Use for anything that deletes. */
  destructive?: boolean;
  /** Disables the buttons while the action is in flight. */
  busy?: boolean;
  onConfirm: () => void;
}

/**
 * A yes/no confirmation.
 *
 * Replaces `window.confirm`, which cannot be styled, ignores dark mode, blocks
 * the main thread, and is suppressed outright by some browsers when it fires
 * outside a direct user gesture -- in which case the guarded action would run
 * with no confirmation at all.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = t("Confirm"),
  cancelLabel = t("Cancel"),
  destructive = false,
  busy = false,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={busy}
            className={cn(destructive && "bg-destructive text-white hover:bg-destructive/90")}
          >
            {busy ? t("Working...") : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
