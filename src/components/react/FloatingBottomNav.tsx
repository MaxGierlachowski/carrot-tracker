"use client";

import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import { TrendingUp, BarChart3 } from "lucide-react";

interface FloatingBottomNavProps {
	activeTab?: 'tracker' | 'statistics';
	onTabChange?: (tab: string) => void;
	className?: string;
	/** When true, renders as actual navigation links instead of buttons. Defaults to true. */
	useLinks?: boolean;
}

export function FloatingBottomNav({
	activeTab: controlledActiveTab,
	onTabChange,
	className,
	useLinks = true,
}: FloatingBottomNavProps) {
	const [internalActiveTab, setInternalActiveTab] = useState<'tracker' | 'statistics'>('tracker');
	const [isVisible, setIsVisible] = useState(false);

	// Use controlled value if provided, otherwise internal state
	const activeTab = controlledActiveTab ?? internalActiveTab;

	useEffect(() => {
		// Small delay for entrance animation
		const timer = setTimeout(() => setIsVisible(true), 100);
		return () => clearTimeout(timer);
	}, []);

	// Sync with URL on mount if not controlled
	useEffect(() => {
		if (controlledActiveTab) return;
		
		const path = window.location.pathname;
		if (path.includes('/statistics')) {
			setInternalActiveTab('statistics');
		} else {
			setInternalActiveTab('tracker');
		}
	}, [controlledActiveTab]);

	const handleTabChange = (tab: 'tracker' | 'statistics') => {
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
	};

	const baseButtonClass = cn(
		"h-11 px-5 rounded-full gap-2 text-sm font-medium transition-all inline-flex items-center justify-center",
		"data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
	);

	const inactiveClass = "hover:bg-muted text-muted-foreground";

	return (
		<div
			className={cn(
				"fixed bottom-0 left-0 right-0 z-50 flex justify-center pb-[env(safe-area-inset-bottom,0px)] px-4 pointer-events-none",
				className,
			)}
		>
			<div
				className={cn(
					"pointer-events-auto mb-4 transition-all duration-300 ease-out",
					isVisible
						? "translate-y-0 opacity-100"
						: "translate-y-4 opacity-0",
				)}
			>
				<nav className="h-14 bg-background/80 backdrop-blur-xl border border-border/50 shadow-xl rounded-full px-2 flex items-center gap-1">
					{useLinks ? (
						<>
							<a
								href="/dashboard/tracker"
								data-state={activeTab === 'tracker' ? 'active' : 'inactive'}
								className={cn(baseButtonClass, activeTab !== 'tracker' && inactiveClass)}
								onClick={() => handleTabChange('tracker')}
							>
								<TrendingUp className="h-4 w-4" />
								<span>Tracker</span>
							</a>
							<a
								href="/dashboard/statistics"
								data-state={activeTab === 'statistics' ? 'active' : 'inactive'}
								className={cn(baseButtonClass, activeTab !== 'statistics' && inactiveClass)}
								onClick={() => handleTabChange('statistics')}
							>
								<BarChart3 className="h-4 w-4" />
								<span>Statistics</span>
							</a>
						</>
					) : (
						<>
							<button
								data-state={activeTab === 'tracker' ? 'active' : 'inactive'}
								className={cn(baseButtonClass, activeTab !== 'tracker' && inactiveClass)}
								onClick={() => handleTabChange('tracker')}
							>
								<TrendingUp className="h-4 w-4" />
								<span>Tracker</span>
							</button>
							<button
								data-state={activeTab === 'statistics' ? 'active' : 'inactive'}
								className={cn(baseButtonClass, activeTab !== 'statistics' && inactiveClass)}
								onClick={() => handleTabChange('statistics')}
							>
								<BarChart3 className="h-4 w-4" />
								<span>Statistics</span>
							</button>
						</>
					)}
				</nav>
			</div>
		</div>
	);
}
