import { Toaster as Sonner } from "sonner";

/**
 * Mounts the toast surface. One instance, rendered by the base layout, is
 * enough for every island: `toast()` from anywhere finds it.
 *
 * Replaces `window.alert`, which cannot be styled, ignores dark mode, and
 * blocks the page until dismissed.
 */
export default function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      // Inherit the app's theme tokens rather than sonner's own palette, so
      // toasts match the surrounding UI in both light and dark mode.
      toastOptions={{
        classNames: {
          toast: "bg-background text-foreground border border-border shadow-lg",
          description: "text-muted-foreground",
          actionButton: "bg-primary text-primary-foreground",
          cancelButton: "bg-muted text-muted-foreground",
          error: "bg-destructive/10 text-destructive border-destructive/30",
        },
      }}
    />
  );
}
