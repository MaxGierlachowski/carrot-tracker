import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

const expenses = [
	{ date: "2025-01-15", description: "Grocery Shopping", category: "Food & Dining", amount: "$125.50" },
	{ date: "2025-01-14", description: "Uber Ride", category: "Transportation", amount: "$28.00" },
	{ date: "2025-01-13", description: "Netflix Subscription", category: "Entertainment", amount: "$15.99" },
	{ date: "2025-01-12", description: "Electricity Bill", category: "Bills & Utilities", amount: "$85.20" },
	{ date: "2025-01-11", description: "Restaurant Dinner", category: "Food & Dining", amount: "$67.50" },
];

export default function ExpenseTable() {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Recent Expenses</CardTitle>
				<CardDescription>A list of your recent spending transactions</CardDescription>
			</CardHeader>
			<CardContent>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Date</TableHead>
							<TableHead>Description</TableHead>
							<TableHead>Category</TableHead>
							<TableHead className="text-right">Amount</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{expenses.map((expense, index) => (
							<TableRow key={index}>
								<TableCell className="font-medium">{expense.date}</TableCell>
								<TableCell>{expense.description}</TableCell>
								<TableCell>
									<Badge variant="secondary">{expense.category}</Badge>
								</TableCell>
								<TableCell className="text-right font-medium">{expense.amount}</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</CardContent>
		</Card>
	);
}




