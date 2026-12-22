import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { hrefFor, type NavItem } from "./nav";

interface NavLinkProps {
  item: NavItem;
  query: string;
  isActive: boolean;
  /** Right-aligned extra, e.g. a sync status. */
  meta?: React.ReactNode;
  onNavigate?: () => void;
}

/** A sidebar (or More sheet) row: 40px, icon and label; the active row is a raised card. */
export function NavLink({ item, query, isActive, meta, onNavigate }: NavLinkProps) {
  const Icon = item.icon;
  return (
    <a
      href={hrefFor(item, query)}
      aria-current={isActive ? "page" : undefined}
      onClick={onNavigate}
      className={cn(
        "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-lg:h-11",
        isActive
          ? "bg-card font-semibold shadow-[0_1px_2px_rgb(0_0_0/.06),0_0_0_1px_var(--border)]"
          : "hover:bg-muted",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn("size-4 shrink-0", isActive ? "text-brand" : "text-muted-foreground")}
      />
      <span className="flex-1 truncate">{t(item.label)}</span>
      {meta}
    </a>
  );
}
