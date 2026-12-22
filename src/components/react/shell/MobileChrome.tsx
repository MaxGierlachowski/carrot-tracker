import { Menu, Plus } from "lucide-react";
import { useEffect, useState } from "react";

import InvitationNotifications from "@/components/react/InvitationNotifications";
import TrackerSwitcher from "@/components/react/TrackerSwitcher";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useHotkey } from "@/hooks/useHotkey";
import { desktopQuery } from "@/hooks/useMediaQuery";
import { emit, onAppEvent } from "@/lib/events";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { TransactionType } from "@/shared/types";

import { hrefFor, moreNav, navItems, type NavKey } from "./nav";
import { NavLink } from "./NavLink";
import { NewTransactionSheet } from "./NewTransactionSheet";
import { useFilterQuery } from "./useNavState";
import { type ShellUser, UserPanel } from "./UserMenu";

/** The on-screen keyboard shrinks the visual viewport; the tab bar hides meanwhile. */
function useKeyboardOpen(): boolean {
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const check = () => setIsOpen(window.innerHeight - viewport.height > 150);
    viewport.addEventListener("resize", check);
    return () => viewport.removeEventListener("resize", check);
  }, []);
  return isOpen;
}

interface MobileChromeProps {
  user: ShellUser;
  active: NavKey | null;
  initialQuery: string;
  /** Whether this server has a support chat. */
  hasSupport: boolean;
}

/**
 * Everything below `lg`: the sticky header, the tab bar with the center plus,
 * the More sheet and the New transaction sheet. Below `lg`, N and every
 * `new-transaction-requested` open the sheet; AppSidebar handles them on
 * desktop.
 */
export default function MobileChrome({
  user,
  active,
  initialQuery,
  hasSupport,
}: MobileChromeProps) {
  const query = useFilterQuery(initialQuery);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addType, setAddType] = useState<TransactionType>("expense");

  useEffect(
    () =>
      onAppEvent(["new-transaction-requested"], (detail) => {
        if (window.matchMedia(desktopQuery).matches) return;
        const type = (detail as { type?: TransactionType } | undefined)?.type ?? "expense";
        setAddType(type);
        setIsAddOpen(true);
      }),
    [],
  );

  useHotkey("n", () => {
    if (!window.matchMedia(desktopQuery).matches) emit("new-transaction-requested");
  });

  const isKeyboardOpen = useKeyboardOpen();

  const moreItems = moreNav.filter((key) => key !== "support" || hasSupport);
  const isMoreActive = active !== null && moreNav.includes(active);

  const tab = (key: NavKey) => {
    const item = navItems[key];
    const Icon = item.icon;
    const isActive = active === key;
    return (
      <a
        href={hrefFor(item, query)}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "flex h-14 flex-col items-center justify-center gap-1 rounded-md text-[11px] font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          isActive ? "font-semibold text-foreground" : "text-muted-foreground",
        )}
      >
        <Icon
          aria-hidden="true"
          className={cn("size-[22px]", isActive && "text-brand")}
          strokeWidth={isActive ? 2.4 : 2}
        />
        {t(item.label)}
      </a>
    );
  };

  return (
    <>
      <header className="sticky top-0 z-30 flex h-[calc(56px+env(safe-area-inset-top))] items-center justify-between gap-2 bg-background pt-[env(safe-area-inset-top)] pr-2 pl-3 lg:hidden">
        <TrackerSwitcher variant="header" />
        <InvitationNotifications variant="header" />
      </header>

      <nav
        aria-label={t("Main")}
        hidden={isKeyboardOpen}
        className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(72px+env(safe-area-inset-bottom))] grid-cols-5 items-start border-t bg-sidebar px-2 pt-2 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {tab("overview")}
        {tab("transactions")}
        <div className="flex justify-center">
          <button
            type="button"
            aria-label={t("Add transaction")}
            aria-keyshortcuts="N"
            onClick={() => emit("new-transaction-requested", { type: "expense" })}
            className="-mt-1.5 inline-flex size-[52px] items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_4px_12px_rgb(0_0_0/.18)] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Plus className="size-6" />
          </button>
        </div>
        {tab("statistics")}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={isMoreOpen}
          onClick={() => setIsMoreOpen(true)}
          className={cn(
            "flex h-14 flex-col items-center justify-center gap-1 rounded-md text-[11px] font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            isMoreActive ? "font-semibold text-foreground" : "text-muted-foreground",
          )}
        >
          <Menu aria-hidden="true" className={cn("size-[22px]", isMoreActive && "text-brand")} />
          {t("More")}
        </button>
      </nav>

      <Sheet open={isMoreOpen} onOpenChange={setIsMoreOpen}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>{t("More")}</SheetTitle>
            <SheetDescription className="sr-only">
              {t("More sections and your account.")}
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-5 overflow-y-auto px-4 pb-6">
            <nav aria-label={t("More sections")}>
              <ul className="flex flex-col gap-0.5">
                {moreItems.map((key) => (
                  <li key={key}>
                    <NavLink
                      item={navItems[key]}
                      query={query}
                      isActive={active === key}
                      onNavigate={() => setIsMoreOpen(false)}
                    />
                  </li>
                ))}
              </ul>
            </nav>
            <UserPanel user={user} className="border-t pt-4" />
          </div>
        </SheetContent>
      </Sheet>

      <NewTransactionSheet
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        type={addType}
        onTypeChange={setAddType}
      />
    </>
  );
}
