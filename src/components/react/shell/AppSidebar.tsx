import { Plus } from "lucide-react";
import { useEffect } from "react";

import InvitationNotifications from "@/components/react/InvitationNotifications";
import { Kbd } from "@/components/react/shared/Kbd";
import TrackerSwitcher from "@/components/react/TrackerSwitcher";
import { buttonVariants } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useHotkey } from "@/hooks/useHotkey";
import { desktopQuery } from "@/hooks/useMediaQuery";
import { emit, onAppEvent } from "@/lib/events";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { TransactionType } from "@/shared/types";

import { CarrotLogo } from "./CarrotLogo";
import { dataNav, mainNav, navItems, type NavKey } from "./nav";
import { NavLink } from "./NavLink";
import { useFilterQuery } from "./useNavState";
import { type ShellUser, UserMenu } from "./UserMenu";

interface AppSidebarProps {
  user: ShellUser;
  active: NavKey | null;
  /** The filter query of the server-rendered page. */
  initialQuery: string;
  /** Whether this server has a support chat. */
  hasSupport: boolean;
}

/** The desktop navigation (lg and up). */
export default function AppSidebar({ user, active, initialQuery, hasSupport }: AppSidebarProps) {
  const query = useFilterQuery(initialQuery);

  // On desktop "new transaction" is the full add page; MobileChrome opens a
  // sheet below lg.
  useEffect(
    () =>
      onAppEvent(["new-transaction-requested"], (detail) => {
        if (!window.matchMedia(desktopQuery).matches) return;
        const type = (detail as { type?: TransactionType } | undefined)?.type ?? "expense";
        window.location.assign(`/dashboard/add-${type}`);
      }),
    [],
  );
  useHotkey("n", () => {
    if (window.matchMedia(desktopQuery).matches) emit("new-transaction-requested");
  });

  return (
    <div className="flex h-full flex-col gap-4 px-3 py-4">
      <a
        href="/dashboard/tracker"
        className="flex h-8 items-center gap-2 rounded-md px-2 text-base font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <CarrotLogo />
        Carrot Tracker
      </a>

      <TrackerSwitcher variant="sidebar" />

      <Tooltip>
        <TooltipTrigger asChild>
          <a
            href="/dashboard/add-expense"
            aria-keyshortcuts="N"
            className={cn(buttonVariants(), "w-full")}
          >
            <Plus />
            {t("Add transaction")}
          </a>
        </TooltipTrigger>
        <TooltipContent side="right">
          {t("New transaction")}{" "}
          <Kbd className="border-primary-foreground/30 bg-transparent text-primary-foreground">
            N
          </Kbd>
        </TooltipContent>
      </Tooltip>

      <nav aria-label={t("Main")} className="flex flex-col gap-4">
        <ul className="flex flex-col gap-0.5">
          {mainNav.map((key) => (
            <li key={key}>
              <NavLink item={navItems[key]} query={query} isActive={active === key} />
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-0.5">
          <p id="nav-data" className="px-3 pb-1 text-xs font-medium text-muted-foreground">
            {t("Data")}
          </p>
          <ul aria-labelledby="nav-data" className="flex flex-col gap-0.5">
            {[...dataNav, "settings" as const].map((key) => (
              <li key={key}>
                <NavLink item={navItems[key]} query={query} isActive={active === key} />
              </li>
            ))}
          </ul>
        </div>
      </nav>

      <div className="mt-auto flex flex-col gap-1 border-t pt-3">
        {hasSupport && (
          <NavLink item={navItems.support} query={query} isActive={active === "support"} />
        )}
        <InvitationNotifications variant="sidebar" />
        <UserMenu user={user} />
      </div>
    </div>
  );
}
