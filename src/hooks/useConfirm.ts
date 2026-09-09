import { useCallback, useRef, useState } from "react";

import type { ConfirmDialogProps } from "@/components/ui/confirm-dialog";

type Options = Pick<
  ConfirmDialogProps,
  "title" | "description" | "confirmLabel" | "cancelLabel" | "destructive"
>;

/**
 * Gives `window.confirm`'s ergonomics to the styled dialog.
 *
 * `const confirm = useConfirm()` then `if (!(await confirm({...}))) return;`
 * reads the same as the blocking call it replaces, so the guard clauses that
 * used it keep their shape. Render `<ConfirmDialog {...dialogProps} />` once,
 * anywhere in the component.
 */
export function useConfirm() {
  const [state, setState] = useState<(Options & { open: boolean }) | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback((options: Options) => {
    setState({ ...options, open: true });
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const settle = useCallback((answer: boolean) => {
    resolver.current?.(answer);
    resolver.current = null;
    setState((s) => (s ? { ...s, open: false } : null));
  }, []);

  const dialogProps: ConfirmDialogProps = {
    open: state?.open ?? false,
    onOpenChange: (open) => {
      // Dismissing by escape or backdrop counts as declining.
      if (!open) settle(false);
    },
    title: state?.title ?? "",
    description: state?.description,
    confirmLabel: state?.confirmLabel,
    cancelLabel: state?.cancelLabel,
    destructive: state?.destructive,
    onConfirm: () => settle(true),
  };

  return { confirm, dialogProps };
}
