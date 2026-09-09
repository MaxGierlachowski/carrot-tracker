import { BarChart3, Plane, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { cn } from "@/lib/utils";

interface FloatingBottomNavProps {
  activeTab?: "tracker" | "statistics" | "trips";
  onTabChange?: (tab: string) => void;
  className?: string;
  /** When true, uses Astro client-side navigation. Defaults to true. */
  useClientNav?: boolean;
}

export function FloatingBottomNav({
  activeTab: controlledActiveTab,
  onTabChange,
  className,
  useClientNav = true,
}: FloatingBottomNavProps) {
  const [internalActiveTab, setInternalActiveTab] = useState<"tracker" | "statistics" | "trips">(
    "tracker",
  );
  const [isVisible, setIsVisible] = useState(false);
  const [navigate, setNavigate] = useState<((href: string) => void) | null>(null);

  // Use controlled value if provided, otherwise internal state
  const activeTab = controlledActiveTab ?? internalActiveTab;

  // Dynamically import navigate from astro:transitions/client
  useEffect(() => {
    if (useClientNav) {
      import("astro:transitions/client")
        .then((mod) => {
          setNavigate(() => mod.navigate);
        })
        .catch(() => {
          // Fallback to standard navigation if astro transitions not available
          setNavigate(null);
        });
    }
  }, [useClientNav]);

  useEffect(() => {
    // Small delay for entrance animation
    const timer = setTimeout(() => setIsVisible(true), 100);
    return () => clearTimeout(timer);
  }, []);

  // Sync with URL on mount if not controlled
  useEffect(() => {
    if (controlledActiveTab) return;

    const path = window.location.pathname;
    if (path.includes("/statistics")) {
      setInternalActiveTab("statistics");
    } else if (path.includes("/trips")) {
      setInternalActiveTab("trips");
    } else {
      setInternalActiveTab("tracker");
    }
  }, [controlledActiveTab]);

  // Get current query parameters to preserve during navigation
  const getQueryParams = useCallback(() => {
    if (typeof window === "undefined") return "";
    const params = new URLSearchParams(window.location.search);
    return params.toString() ? `?${params.toString()}` : "";
  }, []);

  const handleTabChange = useCallback(
    (tab: "tracker" | "statistics" | "trips") => {
      if (!controlledActiveTab) {
        setInternalActiveTab(tab);
      }
      onTabChange?.(tab);

      // Dispatch custom event for backward compatibility
      window.dispatchEvent(
        new CustomEvent("bottom-nav-change", {
          detail: { tab },
        }),
      );
    },
    [controlledActiveTab, onTabChange],
  );

  const handleNavigate = useCallback(
    (tab: "tracker" | "statistics" | "trips", e: React.MouseEvent) => {
      e.preventDefault();

      const baseUrl =
        tab === "tracker"
          ? "/dashboard/tracker"
          : tab === "statistics"
            ? "/dashboard/statistics"
            : "/dashboard/trips";
      const fullUrl = `${baseUrl}${getQueryParams()}`;

      if (navigate) {
        // Use Astro client-side navigation
        navigate(fullUrl);
      } else {
        // Fallback to standard navigation
        window.location.href = fullUrl;
      }

      handleTabChange(tab);
    },
    [navigate, getQueryParams, handleTabChange],
  );

  const baseButtonClass = cn(
    "h-11 px-5 rounded-full gap-2 text-sm font-medium transition-all inline-flex items-center justify-center",
    "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground",
  );

  const inactiveClass = "hover:bg-muted text-muted-foreground";

  return (
    <div
      className={cn(
        "pointer-events-none fixed right-0 bottom-0 left-0 z-[9999] flex justify-center px-4 pb-[env(safe-area-inset-bottom,0px)]",
        "isolate",
        className,
      )}
    >
      <div
        className={cn(
          "pointer-events-auto mb-4 transition-all duration-300 ease-out",
          isVisible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0",
        )}
      >
        <nav className="bg-background/80 border-border/50 flex h-14 items-center gap-1 rounded-full border px-2 shadow-xl backdrop-blur-xl">
          {useClientNav && navigate ? (
            <>
              <button
                data-state={activeTab === "tracker" ? "active" : "inactive"}
                className={cn(baseButtonClass, activeTab !== "tracker" && inactiveClass)}
                onClick={(e) => handleNavigate("tracker", e)}
              >
                <TrendingUp className="h-4 w-4" />
                <span>Tracker</span>
              </button>
              <button
                data-state={activeTab === "trips" ? "active" : "inactive"}
                className={cn(baseButtonClass, activeTab !== "trips" && inactiveClass)}
                onClick={(e) => handleNavigate("trips", e)}
              >
                <Plane className="h-4 w-4" />
                <span>Trips</span>
              </button>
              <button
                data-state={activeTab === "statistics" ? "active" : "inactive"}
                className={cn(baseButtonClass, activeTab !== "statistics" && inactiveClass)}
                onClick={(e) => handleNavigate("statistics", e)}
              >
                <BarChart3 className="h-4 w-4" />
                <span>Statistics</span>
              </button>
            </>
          ) : (
            <>
              <a
                href="/dashboard/tracker"
                data-state={activeTab === "tracker" ? "active" : "inactive"}
                className={cn(baseButtonClass, activeTab !== "tracker" && inactiveClass)}
                onClick={() => handleTabChange("tracker")}
              >
                <TrendingUp className="h-4 w-4" />
                <span>Tracker</span>
              </a>
              <a
                href="/dashboard/trips"
                data-state={activeTab === "trips" ? "active" : "inactive"}
                className={cn(baseButtonClass, activeTab !== "trips" && inactiveClass)}
                onClick={() => handleTabChange("trips")}
              >
                <Plane className="h-4 w-4" />
                <span>Trips</span>
              </a>
              <a
                href="/dashboard/statistics"
                data-state={activeTab === "statistics" ? "active" : "inactive"}
                className={cn(baseButtonClass, activeTab !== "statistics" && inactiveClass)}
                onClick={() => handleTabChange("statistics")}
              >
                <BarChart3 className="h-4 w-4" />
                <span>Statistics</span>
              </a>
            </>
          )}
        </nav>
      </div>
    </div>
  );
}
