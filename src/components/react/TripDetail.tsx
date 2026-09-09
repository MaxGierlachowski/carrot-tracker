import { ArrowLeft, Calendar, Plane, Plus, Search, Unlink, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Tables } from "@/lib/database.types";
import { cn } from "@/lib/utils";

type Trip = Tables<"trips">;
type Expense = Tables<"expenses">;
type Income = Tables<"incomes">;
type TripTransaction = Tables<"trip_transactions">;

interface TripDetailProps {
  tripId: number;
}

interface TripData {
  trip: Trip;
  transactions: TripTransaction[];
  expenses: Expense[];
  incomes: Income[];
}

type LinkDialogMode = "expenses" | "income" | null;

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
];

// Separate LinkDialog component for better organization
interface LinkDialogProps {
  isOpen: boolean;
  onClose: () => void;
  mode: LinkDialogMode;
  availableItems: Expense[] | Income[];
  selectedIds: number[];
  onToggleSelection: (id: number) => void;
  onLink: () => void;
  isLinking: boolean;
  formatCurrency: (amount: number) => string;
}

function LinkDialog({
  isOpen,
  onClose,
  mode,
  availableItems,
  selectedIds,
  onToggleSelection,
  onLink,
  isLinking,
  formatCurrency,
}: LinkDialogProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return availableItems;
    const query = searchQuery.toLowerCase();
    return availableItems.filter((item) => item.description.toLowerCase().includes(query));
  }, [availableItems, searchQuery]);

  const isExpense = mode === "expenses";
  const title = isExpense ? "Link Expenses" : "Link Income";
  const description = isExpense
    ? "Select expenses to link to this trip."
    : "Select income to link to this trip.";
  const emptyMessage = isExpense
    ? "No available expenses to link."
    : "No available income to link.";
  const buttonText = isExpense ? "Link Selected Expenses" : "Link Selected Income";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl gap-0 overflow-hidden p-0">
        {/* Fixed Header */}
        <div className="bg-background border-b px-6 pt-6 pb-4">
          <DialogHeader className="space-y-2">
            <div className="flex items-center justify-between">
              <DialogTitle>{title}</DialogTitle>
              <button
                onClick={onClose}
                className="hover:bg-muted rounded-full p-1 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          {/* Fixed Search Bar */}
          <div className="relative mt-4">
            <Search className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
            <Input
              placeholder="Search by description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="max-h-[400px] overflow-y-auto px-6 py-4">
          {filteredItems.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center">
              {searchQuery ? "No matching items found." : emptyMessage}
            </p>
          ) : (
            <div className="space-y-2">
              {filteredItems.map((item) => {
                const date = isExpense
                  ? (item as Expense).expense_date
                  : (item as Income).income_date;
                return (
                  <div
                    key={item.id}
                    className="hover:bg-muted/50 flex items-center space-x-3 rounded-lg border p-3 transition-colors"
                  >
                    <Checkbox
                      checked={selectedIds.includes(item.id)}
                      onCheckedChange={() => onToggleSelection(item.id)}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{item.description}</p>
                      <div className="text-muted-foreground flex items-center gap-2 text-sm">
                        <Badge variant="secondary">{item.category}</Badge>
                        <span>{new Date(date).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 font-medium",
                        isExpense ? "text-red-500" : "text-green-500",
                      )}
                    >
                      {formatCurrency(item.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Fixed Footer */}
        <div className="bg-background flex justify-end gap-2 border-t px-6 py-4">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onLink} disabled={isLinking || selectedIds.length === 0}>
            {isLinking ? "Linking..." : `${buttonText} (${selectedIds.length})`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function TripDetail({ tripId }: TripDetailProps) {
  const [data, setData] = useState<TripData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [linkDialogMode, setLinkDialogMode] = useState<LinkDialogMode>(null);
  const [availableTransactions, setAvailableTransactions] = useState<{
    expenses: Expense[];
    incomes: Income[];
  }>({ expenses: [], incomes: [] });
  const [selectedExpenses, setSelectedExpenses] = useState<number[]>([]);
  const [selectedIncomes, setSelectedIncomes] = useState<number[]>([]);
  const [isLinking, setIsLinking] = useState(false);

  const fetchTripData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(`/api/trips/${tripId}`);
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Trip not found");
        }
        throw new Error("Failed to fetch trip data");
      }
      const result = await response.json();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    fetchTripData();
  }, [fetchTripData]);

  const fetchAvailableTransactions = useCallback(async () => {
    try {
      const [expensesRes, incomesRes] = await Promise.all([
        fetch("/api/expenses"),
        fetch("/api/incomes"),
      ]);

      const expensesData = expensesRes.ok ? await expensesRes.json() : { data: [] };
      const incomesData = incomesRes.ok ? await incomesRes.json() : { data: [] };

      // Filter out already linked transactions
      const linkedExpenseIds = new Set(
        data?.transactions
          .filter((t) => t.transaction_type === "expense")
          .map((t) => t.transaction_id) || [],
      );
      const linkedIncomeIds = new Set(
        data?.transactions
          .filter((t) => t.transaction_type === "income")
          .map((t) => t.transaction_id) || [],
      );

      setAvailableTransactions({
        expenses: (expensesData.data || []).filter((e: Expense) => !linkedExpenseIds.has(e.id)),
        incomes: (incomesData.data || []).filter((i: Income) => !linkedIncomeIds.has(i.id)),
      });
    } catch (err) {
      console.error("Error fetching available transactions:", err);
    }
  }, [data?.transactions]);

  useEffect(() => {
    if (linkDialogMode) {
      fetchAvailableTransactions();
      // Reset selections when opening dialog
      setSelectedExpenses([]);
      setSelectedIncomes([]);
    }
  }, [linkDialogMode, fetchAvailableTransactions]);

  const handleLinkTransactions = async () => {
    setIsLinking(true);
    try {
      if (linkDialogMode === "expenses") {
        // Link selected expenses
        for (const expenseId of selectedExpenses) {
          await fetch(`/api/trips/${tripId}/transactions`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transaction_type: "expense",
              transaction_id: expenseId,
            }),
          });
        }
      } else if (linkDialogMode === "income") {
        // Link selected incomes
        for (const incomeId of selectedIncomes) {
          await fetch(`/api/trips/${tripId}/transactions`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transaction_type: "income",
              transaction_id: incomeId,
            }),
          });
        }
      }

      setSelectedExpenses([]);
      setSelectedIncomes([]);
      setLinkDialogMode(null);
      fetchTripData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsLinking(false);
    }
  };

  const handleToggleExpense = (id: number) => {
    setSelectedExpenses((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const handleToggleIncome = (id: number) => {
    setSelectedIncomes((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const handleUnlinkTransaction = async (
    transactionType: "expense" | "income",
    transactionId: number,
  ) => {
    try {
      const response = await fetch(`/api/trips/${tripId}/transactions`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transaction_type: transactionType,
          transaction_id: transactionId,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to unlink transaction");
      }

      fetchTripData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(amount);
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Not set";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  // Calculate statistics
  const stats = useMemo(() => {
    if (!data) return null;

    const totalExpenses = data.expenses.reduce((sum, e) => sum + e.amount, 0);
    const totalIncome = data.incomes.reduce((sum, i) => sum + i.amount, 0);
    const netAmount = totalIncome - totalExpenses;

    // Group expenses by category
    const expensesByCategory = data.expenses.reduce(
      (acc, expense) => {
        acc[expense.category] = (acc[expense.category] || 0) + expense.amount;
        return acc;
      },
      {} as Record<string, number>,
    );

    const categoryData = Object.entries(expensesByCategory).map(([name, value]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      value,
    }));

    // Group expenses by date for bar chart
    const expensesByDate = data.expenses.reduce(
      (acc, expense) => {
        const date = expense.expense_date;
        acc[date] = (acc[date] || 0) + expense.amount;
        return acc;
      },
      {} as Record<string, number>,
    );

    const timelineData = Object.entries(expensesByDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, amount]) => ({
        date: new Date(date).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
        amount,
      }));

    return {
      totalExpenses,
      totalIncome,
      netAmount,
      categoryData,
      timelineData,
    };
  }, [data]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="border-primary h-8 w-8 animate-spin rounded-full border-b-2" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4">
        <a
          href="/dashboard/trips"
          className="text-muted-foreground hover:text-foreground mb-4 inline-flex items-center text-sm"
        >
          <ArrowLeft className="mr-1 h-4 w-4" />
          Back to Trips
        </a>
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-red-500">{error || "Trip not found"}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { trip, expenses, incomes } = data;

  return (
    <div className="bg-background min-h-screen">
      {/* Full-screen Header with Cover Image */}
      <div className="relative h-[50vh] min-h-[400px] w-full overflow-hidden">
        {/* Background Image */}
        {trip.cover_photo_url ? (
          <img
            src={trip.cover_photo_url}
            alt={trip.title}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="from-primary/30 to-primary/10 absolute inset-0 flex items-center justify-center bg-gradient-to-br">
            <Plane className="text-primary/30 h-24 w-24" />
          </div>
        )}

        {/* Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/10" />

        {/* Header Content */}
        <div className="absolute inset-0 flex flex-col justify-between p-6 sm:p-8">
          {/* Back Button */}
          <div>
            <a
              href="/dashboard/trips"
              className="inline-flex items-center rounded-full bg-black/20 px-4 py-2 text-sm text-white/90 backdrop-blur-sm transition-colors hover:bg-black/30 hover:text-white"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Trips
            </a>
          </div>

          {/* Title and Description */}
          <div className="text-white">
            <h1 className="mb-2 text-3xl font-bold drop-shadow-lg sm:text-4xl md:text-5xl">
              {trip.title}
            </h1>
            {trip.description && (
              <p className="max-w-2xl text-lg text-white/90 drop-shadow-md">{trip.description}</p>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="relative z-10 container mx-auto -mt-16 max-w-7xl px-4 py-8">
        {/* Stats Card */}
        <Card className="mb-8 shadow-xl">
          <CardContent className="p-6">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">
              <div>
                <p className="text-muted-foreground mb-1 text-sm">Start Date</p>
                <p className="flex items-center gap-1 font-medium">
                  <Calendar className="text-muted-foreground h-4 w-4" />
                  {formatDate(trip.start_date)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground mb-1 text-sm">End Date</p>
                <p className="flex items-center gap-1 font-medium">
                  <Calendar className="text-muted-foreground h-4 w-4" />
                  {formatDate(trip.end_date)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground mb-1 text-sm">Expenses</p>
                <p className="font-medium text-red-500">
                  {stats ? formatCurrency(stats.totalExpenses) : "$0.00"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground mb-1 text-sm">Income</p>
                <p className="font-medium text-green-500">
                  {stats ? formatCurrency(stats.totalIncome) : "$0.00"}
                </p>
              </div>
            </div>

            {/* Net Amount */}
            <div className="mt-4 border-t pt-4">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground text-sm">Net Amount</span>
                <span
                  className={cn(
                    "text-xl font-bold",
                    stats && stats.netAmount >= 0 ? "text-green-500" : "text-red-500",
                  )}
                >
                  {stats ? formatCurrency(stats.netAmount) : "$0.00"}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList className="grid w-full grid-cols-3 lg:inline-grid lg:w-auto">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="expenses">Expenses ({expenses.length})</TabsTrigger>
            <TabsTrigger value="income">Income ({incomes.length})</TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-4">
            {stats && stats.categoryData.length > 0 ? (
              <>
                {/* Category Breakdown */}
                <Card>
                  <CardHeader>
                    <CardTitle>Spending by Category</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={stats.categoryData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {stats.categoryData.map((_, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value: number) => formatCurrency(value)} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {stats.categoryData.map((category, index) => (
                        <div key={category.name} className="flex items-center gap-1 text-sm">
                          <div
                            className="h-3 w-3 rounded-full"
                            style={{
                              backgroundColor: COLORS[index % COLORS.length],
                            }}
                          />
                          <span>{category.name}</span>
                          <span className="text-muted-foreground">
                            ({formatCurrency(category.value)})
                          </span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Timeline */}
                {stats.timelineData.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Spending Timeline</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={stats.timelineData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="date" />
                            <YAxis tickFormatter={(value) => `$${value}`} />
                            <Tooltip formatter={(value: number) => formatCurrency(value)} />
                            <Bar dataKey="amount" fill="hsl(var(--primary))" />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            ) : (
              <Card>
                <CardContent className="py-12 text-center">
                  <p className="text-muted-foreground">No expenses linked to this trip yet.</p>
                  <Button className="mt-4" onClick={() => setLinkDialogMode("expenses")}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Expenses
                  </Button>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Expenses Tab */}
          <TabsContent value="expenses" className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Linked Expenses</h3>
              <Button onClick={() => setLinkDialogMode("expenses")}>
                <Plus className="mr-2 h-4 w-4" />
                Add Expenses
              </Button>
            </div>

            {expenses.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center">
                  <p className="text-muted-foreground">No expenses linked to this trip.</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2">
                {expenses.map((expense) => (
                  <Card key={expense.id}>
                    <CardContent className="flex items-center justify-between p-4">
                      <div>
                        <p className="font-medium">{expense.description}</p>
                        <div className="text-muted-foreground flex items-center gap-2 text-sm">
                          <Badge variant="secondary">{expense.category}</Badge>
                          <span>{new Date(expense.expense_date).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-semibold text-red-500">
                          {formatCurrency(expense.amount)}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleUnlinkTransaction("expense", expense.id)}
                        >
                          <Unlink className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                <Card className="bg-muted/50">
                  <CardContent className="flex items-center justify-between p-4">
                    <span className="font-medium">Total Expenses</span>
                    <span className="font-bold text-red-500">
                      {stats ? formatCurrency(stats.totalExpenses) : "$0.00"}
                    </span>
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>

          {/* Income Tab */}
          <TabsContent value="income" className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Linked Income</h3>
              <Button onClick={() => setLinkDialogMode("income")}>
                <Plus className="mr-2 h-4 w-4" />
                Add Income
              </Button>
            </div>

            {incomes.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center">
                  <p className="text-muted-foreground">No income linked to this trip.</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2">
                {incomes.map((income) => (
                  <Card key={income.id}>
                    <CardContent className="flex items-center justify-between p-4">
                      <div>
                        <p className="font-medium">{income.description}</p>
                        <div className="text-muted-foreground flex items-center gap-2 text-sm">
                          <Badge variant="secondary">{income.category}</Badge>
                          <span>{new Date(income.income_date).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-semibold text-green-500">
                          {formatCurrency(income.amount)}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleUnlinkTransaction("income", income.id)}
                        >
                          <Unlink className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                <Card className="bg-muted/50">
                  <CardContent className="flex items-center justify-between p-4">
                    <span className="font-medium">Total Income</span>
                    <span className="font-bold text-green-500">
                      {stats ? formatCurrency(stats.totalIncome) : "$0.00"}
                    </span>
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Link Dialogs - Separate flows for expenses and income */}
      <LinkDialog
        isOpen={linkDialogMode === "expenses"}
        onClose={() => setLinkDialogMode(null)}
        mode="expenses"
        availableItems={availableTransactions.expenses}
        selectedIds={selectedExpenses}
        onToggleSelection={handleToggleExpense}
        onLink={handleLinkTransactions}
        isLinking={isLinking}
        formatCurrency={formatCurrency}
      />

      <LinkDialog
        isOpen={linkDialogMode === "income"}
        onClose={() => setLinkDialogMode(null)}
        mode="income"
        availableItems={availableTransactions.incomes}
        selectedIds={selectedIncomes}
        onToggleSelection={handleToggleIncome}
        onLink={handleLinkTransactions}
        isLinking={isLinking}
        formatCurrency={formatCurrency}
      />
    </div>
  );
}
