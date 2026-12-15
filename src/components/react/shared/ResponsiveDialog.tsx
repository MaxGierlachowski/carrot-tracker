import type { ReactNode } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";

interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Buttons; sticky at the bottom of the sheet on mobile. */
  footer?: ReactNode;
  /** A lead before the title, e.g. a merchant avatar. */
  icon?: ReactNode;
  /**
   * Desktop only: header, body and a tinted footer band separated by a rule,
   * as in the edit dialog, instead of one padded block.
   */
  sectioned?: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * A centred Dialog from `lg` up, a bottom Sheet below it. Same content, same
 * props, so a form opens the way each device expects.
 */
export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  footer,
  icon,
  sectioned = false,
  children,
  className,
}: ResponsiveDialogProps) {
  const isDesktop = useIsDesktop();

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className={cn(
            "max-h-[90dvh] overflow-y-auto sm:max-w-[560px]",
            sectioned && "gap-0 p-0",
            className,
          )}
        >
          <DialogHeader className={cn("pr-10", sectioned && "px-6 pt-6 pr-16 pb-2")}>
            <div className="flex items-start gap-3">
              {icon}
              <div className="flex min-w-0 flex-col gap-1">
                <DialogTitle className="text-lg">{title}</DialogTitle>
                {description && <DialogDescription>{description}</DialogDescription>}
              </div>
            </div>
          </DialogHeader>
          {sectioned ? <div className="px-6 py-4">{children}</div> : children}
          {footer && (
            <DialogFooter
              className={cn(sectioned && "rounded-b-2xl border-t bg-background px-6 py-4")}
            >
              {footer}
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className={cn("gap-0", className)}>
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          {description ? (
            <SheetDescription>{description}</SheetDescription>
          ) : (
            <SheetDescription className="sr-only">{title}</SheetDescription>
          )}
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {footer && <SheetFooter>{footer}</SheetFooter>}
      </SheetContent>
    </Sheet>
  );
}
