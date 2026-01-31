"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Plus, Calendar, Repeat } from "lucide-react";

export default function ExpenseForm() {
	const [hasEndDate, setHasEndDate] = useState(false);

	return (
		<Card className="h-full flex flex-col">
			<CardHeader>
				<CardTitle>Add New Expense</CardTitle>
				<CardDescription>Record a new expense to track your spending</CardDescription>
			</CardHeader>
			<CardContent className="flex-1 flex flex-col">
				<Tabs defaultValue="one-time" className="w-full flex-1 flex flex-col">
					<TabsList className="grid w-full grid-cols-2 mb-6">
						<TabsTrigger value="one-time">
							<Calendar className="mr-2 h-4 w-4" />
							One-time
						</TabsTrigger>
						<TabsTrigger value="recurring">
							<Repeat className="mr-2 h-4 w-4" />
							Recurring
						</TabsTrigger>
					</TabsList>

					{/* One-time Expense Form */}
					<TabsContent value="one-time" className="flex-1">
						<form className="space-y-4 h-full flex flex-col">
							<div className="grid gap-4 md:grid-cols-2">
								<div className="space-y-2">
									<Label htmlFor="description">Description</Label>
									<Input id="description" placeholder="e.g., Groceries, Coffee, etc." />
								</div>
								<div className="space-y-2">
									<Label htmlFor="amount">Amount</Label>
									<Input id="amount" type="number" placeholder="0.00" step="0.01" />
								</div>
							</div>
							<div className="grid gap-4 md:grid-cols-2">
								<div className="space-y-2">
									<Label htmlFor="category">Category</Label>
									<Select>
										<SelectTrigger id="category">
											<SelectValue placeholder="Select category" />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="food">Food & Dining</SelectItem>
											<SelectItem value="transport">Transportation</SelectItem>
											<SelectItem value="shopping">Shopping</SelectItem>
											<SelectItem value="bills">Bills & Utilities</SelectItem>
											<SelectItem value="entertainment">Entertainment</SelectItem>
											<SelectItem value="health">Health & Fitness</SelectItem>
											<SelectItem value="other">Other</SelectItem>
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-2">
									<Label htmlFor="date">Date</Label>
									<Input id="date" type="date" />
								</div>
							</div>
							<Button type="submit" className="w-full md:w-auto">
								<Plus className="mr-2 h-4 w-4" />
								Add Expense
							</Button>
						</form>
					</TabsContent>

					{/* Recurring Expense Form */}
					<TabsContent value="recurring" className="flex-1">
						<form className="space-y-4 h-full flex flex-col">
							<div className="grid gap-4 md:grid-cols-2">
								<div className="space-y-2">
									<Label htmlFor="recurring-description">Description</Label>
									<Input id="recurring-description" placeholder="e.g., Netflix Subscription, Rent, etc." />
								</div>
								<div className="space-y-2">
									<Label htmlFor="recurring-amount">Amount</Label>
									<Input id="recurring-amount" type="number" placeholder="0.00" step="0.01" />
								</div>
							</div>
							<div className="grid gap-4 md:grid-cols-2">
								<div className="space-y-2">
									<Label htmlFor="recurring-category">Category</Label>
									<Select>
										<SelectTrigger id="recurring-category">
											<SelectValue placeholder="Select category" />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="food">Food & Dining</SelectItem>
											<SelectItem value="transport">Transportation</SelectItem>
											<SelectItem value="shopping">Shopping</SelectItem>
											<SelectItem value="bills">Bills & Utilities</SelectItem>
											<SelectItem value="entertainment">Entertainment</SelectItem>
											<SelectItem value="health">Health & Fitness</SelectItem>
											<SelectItem value="other">Other</SelectItem>
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-2">
									<Label htmlFor="frequency">Frequency</Label>
									<Select>
										<SelectTrigger id="frequency">
											<SelectValue placeholder="Select frequency" />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="daily">Daily</SelectItem>
											<SelectItem value="weekly">Weekly</SelectItem>
											<SelectItem value="monthly">Monthly</SelectItem>
											<SelectItem value="yearly">Yearly</SelectItem>
										</SelectContent>
									</Select>
								</div>
							</div>
							<div className="grid gap-4 md:grid-cols-2">
								<div className="space-y-2">
									<Label htmlFor="start-date">Start Date</Label>
									<Input id="start-date" type="date" />
								</div>
								<div className="space-y-2">
									<div className="flex items-center justify-between">
										<Label htmlFor="end-date">End Date (Optional)</Label>
										<div className="flex items-center space-x-2">
											<Switch
												id="has-end-date"
												checked={hasEndDate}
												onCheckedChange={setHasEndDate}
											/>
											<Label htmlFor="has-end-date" className="text-xs text-muted-foreground">
												Set end date
											</Label>
										</div>
									</div>
									{hasEndDate ? (
										<Input id="end-date" type="date" />
									) : (
										<Input id="end-date" type="date" disabled placeholder="No end date" />
									)}
								</div>
							</div>
							<Button type="submit" className="w-full md:w-auto">
								<Plus className="mr-2 h-4 w-4" />
								Add Recurring Expense
							</Button>
						</form>
					</TabsContent>
				</Tabs>
			</CardContent>
		</Card>
	);
}
