"use client";

import { useState, useEffect } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { TrendingUp, BarChart3 } from "lucide-react";

interface FloatingBottomNavProps {
	defaultTab?: string;
	onTabChange?: (tab: string) => void;
	className?: string;
}

export function FloatingBottomNav({
	defaultTab = "tracker",
	onTabChange,
	className,
}: FloatingBottomNavProps) {
	const [activeTab, setActiveTab] = useState(defaultTab);
	const [isVisible, setIsVisible] = useState(false);

	useEffect(() => {
		// Small delay for entrance animation
		const timer = setTimeout(() => setIsVisible(true), 100);
		return () => clearTimeout(timer);
	}, []);

	const handleTabChange = (value: string) => {
		setActiveTab(value);
		onTabChange?.(value);

		// Dispatch custom event for cross-component communication
		window.dispatchEvent(
			new CustomEvent("bottom-nav-change", {
				detail: { tab: value },
			}),
		);
	};

	return (
		<div
			className={cn(
				"fixed bottom-0 left-0 right-0 z-[100] flex justify-center pb-[env(safe-area-inset-bottom,0px)] px-4 pointer-events-none",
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
				<Tabs
					value={activeTab}
					onValueChange={handleTabChange}
					className="w-auto"
				>
					<TabsList className="h-14 bg-background/80 backdrop-blur-xl border border-border/50 shadow-xl rounded-full px-2 gap-1">
						<TabsTrigger
							value="tracker"
							className="h-11 px-5 rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-2 text-sm font-medium transition-all"
						>
							<TrendingUp className="h-4 w-4" />
							<span>Tracker</span>
						</TabsTrigger>
						<TabsTrigger
							value="statistics"
							className="h-11 px-5 rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-2 text-sm font-medium transition-all"
						>
							<BarChart3 className="h-4 w-4" />
							<span>Statistics</span>
						</TabsTrigger>
					</TabsList>
				</Tabs>
			</div>
		</div>
	);
}
