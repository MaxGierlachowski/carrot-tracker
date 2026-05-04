"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import type { DateRange } from "react-day-picker";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";

export interface FilterState {
	search: string;
	categories: string[];
	sortBy: "transaction_date" | "amount" | "description" | "created_at";
	sortOrder: "asc" | "desc";
	dateRange: DateRange | undefined;
}

interface TransactionFiltersProps {
	onFiltersChange: (filters: FilterState) => void;
	className?: string;
}

const expenseCategories = [
	{ value: "food", label: "Food & Dining" },
	{ value: "transport", label: "Transportation" },
	{ value: "shopping", label: "Shopping" },
	{ value: "bills", label: "Bills & Utilities" },
	{ value: "entertainment", label: "Entertainment" },
	{ value: "health", label: "Health & Fitness" },
	{ value: "other", label: "Other" },
];

const incomeCategories = [
	{ value: "salary", label: "Salary" },
	{ value: "freelance", label: "Freelance" },
	{ value: "investment", label: "Investment" },
	{ value: "rental", label: "Rental" },
	{ value: "business", label: "Business" },
	{ value: "gift", label: "Gift" },
	{ value: "refund", label: "Refund" },
	{ value: "other", label: "Other" },
];

const allCategories = [...expenseCategories, ...incomeCategories];

const sortOptions = [
	{ value: "transaction_date:desc", label: "Date (newest first)" },
	{ value: "transaction_date:asc", label: "Date (oldest first)" },
	{ value: "amount:desc", label: "Amount (high to low)" },
	{ value: "amount:asc", label: "Amount (low to high)" },
	{ value: "description:asc", label: "Description (A-Z)" },
	{ value: "description:desc", label: "Description (Z-A)" },
];

export default function TransactionFilters({ onFiltersChange, className }: TransactionFiltersProps) {
	const [search, setSearch] = useState("");
	const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
	const [sortValue, setSortValue] = useState("transaction_date:desc");
	const [dateRange, setDateRange] = useState<DateRange | undefined>({
		from: startOfMonth(new Date()),
		to: endOfMonth(new Date()),
	});
	const [isCalendarOpen, setIsCalendarOpen] = useState(false);
	const [isMobile, setIsMobile] = useState(false);

	useEffect(() => {
		const mq = window.matchMedia("(max-width: 639px)");
		setIsMobile(mq.matches);
		const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
		mq.addEventListener("change", handler);
		return () => mq.removeEventListener("change", handler);
	}, []);

	const debouncedSearch = useCallback(
		((value: string) => {
			setSearch(value);
		}),
		[]
	);

	const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		debouncedSearch(e.target.value);
	};

	const toggleCategory = (category: string) => {
		setSelectedCategories((prev) =>
			prev.includes(category)
				? prev.filter((c) => c !== category)
				: [...prev, category]
		);
	};

	const clearFilters = () => {
		setSearch("");
		setSelectedCategories([]);
		setSortValue("transaction_date:desc");
		setDateRange(undefined);
	};

	const hasActiveFilters =
		search || selectedCategories.length > 0 || sortValue !== "transaction_date:desc" || !dateRange;

	const [sortBy, sortOrder] = sortValue.split(":") as [
		FilterState["sortBy"],
		FilterState["sortOrder"]
	];

	const filters = useMemo(
		() => ({
			search,
			categories: selectedCategories,
			sortBy,
			sortOrder,
			dateRange,
		}),
		[search, selectedCategories, sortBy, sortOrder, dateRange]
	);

	useEffect(() => {
		onFiltersChange(filters);
	}, [filters, onFiltersChange]);

	const activeFilterCount =
		(search ? 1 : 0) +
		selectedCategories.length +
		(sortValue !== "transaction_date:desc" ? 1 : 0) +
		(!dateRange ? 1 : 0);

	const formatDateRange = () => {
		if (!dateRange?.from) return "All time";
		if (dateRange.to) {
			return `${format(dateRange.from, "MMM d")} - ${format(dateRange.to, "MMM d, yyyy")}`;
		}
		return format(dateRange.from, "MMM d, yyyy");
	};

	return (
		<div className={cn("space-y-4", className)}>
			{/* Main filter bar */}
			<div className="flex flex-col sm:flex-row gap-3">
				{/* Search */}
				<div className="relative flex-1">
					<Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
					<Input
						placeholder="Search transactions..."
						value={search}
						onChange={handleSearchChange}
						className="pl-9"
					/>
					{search && (
						<Button
							variant="ghost"
							size="icon"
							className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
							onClick={() => setSearch("")}
						>
							<X className="h-3 w-3" />
						</Button>
					)}
				</div>

				{/* Date Range Picker */}
				<Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
					<PopoverTrigger asChild>
						<Button variant="outline" className="justify-start min-w-[160px]">
							<span className="truncate">{formatDateRange()}</span>
						</Button>
					</PopoverTrigger>
					<PopoverContent className="w-auto p-0" align="start">
						<div className="p-3">
							<Calendar
								mode="range"
								selected={dateRange}
								onSelect={(range) => {
									setDateRange(range);
									if (range?.from && range?.to) {
										setTimeout(() => setIsCalendarOpen(false), 200);
									}
								}}
								numberOfMonths={isMobile ? 1 : 2}
							/>
							<div className="flex justify-between mt-3 pt-3 border-t">
								<Button
									variant="ghost"
									size="sm"
									onClick={() => {
										setDateRange({
											from: startOfMonth(new Date()),
											to: endOfMonth(new Date()),
										});
									}}
								>
									This month
								</Button>
								<Button
									variant="ghost"
									size="sm"
									onClick={() => setDateRange(undefined)}
								>
									All time
								</Button>
							</div>
						</div>
					</PopoverContent>
				</Popover>

				{/* Sort */}
				<Select value={sortValue} onValueChange={setSortValue}>
					<SelectTrigger className="w-full sm:w-[180px]">
						<SelectValue placeholder="Sort by" />
					</SelectTrigger>
					<SelectContent>
						{sortOptions.map((option) => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>

				{/* Category Filter Popover */}
				<Popover>
					<PopoverTrigger asChild>
						<Button variant="outline" className="gap-2">
							<SlidersHorizontal className="h-4 w-4" />
							<span className="hidden sm:inline">Categories</span>
							{selectedCategories.length > 0 && (
								<Badge variant="secondary" className="ml-1">
									{selectedCategories.length}
								</Badge>
							)}
						</Button>
					</PopoverTrigger>
					<PopoverContent className="w-[280px] p-4" align="end">
						<div className="space-y-4">
							<div>
								<p className="text-sm font-medium mb-2">Expense Categories</p>
								<div className="space-y-2">
									{expenseCategories.map((cat) => (
										<div key={cat.value} className="flex items-center space-x-2">
											<Checkbox
												id={`expense-${cat.value}`}
												checked={selectedCategories.includes(cat.value)}
												onCheckedChange={() => toggleCategory(cat.value)}
											/>
											<label
												htmlFor={`expense-${cat.value}`}
												className="text-sm cursor-pointer"
											>
												{cat.label}
											</label>
										</div>
									))}
								</div>
							</div>
							<div className="border-t pt-3">
								<p className="text-sm font-medium mb-2">Income Categories</p>
								<div className="space-y-2">
									{incomeCategories.map((cat) => (
										<div key={cat.value} className="flex items-center space-x-2">
											<Checkbox
												id={`income-${cat.value}`}
												checked={selectedCategories.includes(cat.value)}
												onCheckedChange={() => toggleCategory(cat.value)}
											/>
											<label
												htmlFor={`income-${cat.value}`}
												className="text-sm cursor-pointer"
											>
												{cat.label}
											</label>
										</div>
									))}
								</div>
							</div>
							{selectedCategories.length > 0 && (
								<Button
									variant="ghost"
									size="sm"
									className="w-full"
									onClick={() => setSelectedCategories([])}
								>
									Clear categories
								</Button>
							)}
						</div>
					</PopoverContent>
				</Popover>

				{/* Clear all */}
				{hasActiveFilters && (
					<Button variant="ghost" size="icon" onClick={clearFilters} className="shrink-0">
						<X className="h-4 w-4" />
					</Button>
				)}
			</div>

			{/* Active filters display */}
			{activeFilterCount > 0 && (
				<div className="flex flex-wrap gap-2">
					{search && (
						<Badge variant="secondary" className="gap-1">
							Search: {search}
							<button onClick={() => setSearch("")} className="ml-1 hover:text-destructive">
								<X className="h-3 w-3" />
							</button>
						</Badge>
					)}
					{selectedCategories.map((cat) => (
						<Badge key={cat} variant="secondary" className="gap-1">
							{allCategories.find((c) => c.value === cat)?.label || cat}
							<button
								onClick={() => toggleCategory(cat)}
								className="ml-1 hover:text-destructive"
							>
								<X className="h-3 w-3" />
							</button>
						</Badge>
					))}
					{sortValue !== "transaction_date:desc" && (
						<Badge variant="secondary" className="gap-1">
							{sortOptions.find((o) => o.value === sortValue)?.label}
							<button
								onClick={() => setSortValue("transaction_date:desc")}
								className="ml-1 hover:text-destructive"
							>
								<X className="h-3 w-3" />
							</button>
						</Badge>
					)}
				</div>
			)}
		</div>
	);
}
