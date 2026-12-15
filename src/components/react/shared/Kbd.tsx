import { cn } from "@/lib/utils";

/** A key name, e.g. <Kbd>N</Kbd>. */
export function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-border bg-card px-1 font-mono text-xs font-normal text-foreground",
        className,
      )}
      {...props}
    />
  );
}
