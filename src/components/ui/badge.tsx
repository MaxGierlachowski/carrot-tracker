import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex h-[22px] w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full px-2 text-xs font-medium whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        neutral: "bg-muted text-foreground",
        outline: "text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]",
        expense: "bg-expense-soft text-expense",
        income: "bg-income-soft text-income",
        transfer: "bg-transfer-soft text-transfer",
        ai: "bg-ai-soft text-ai",
        warning: "bg-warning-surface text-warning",
        brand: "bg-brand-soft text-brand-ink",
        // shadcn's original names, kept so existing call sites still compile.
        default: "bg-primary text-primary-foreground",
        secondary: "bg-muted text-foreground",
        destructive: "bg-expense-soft text-expense",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span";

  return (
    <Comp data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
