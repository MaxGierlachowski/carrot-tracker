import { ArrowLeft, Calendar, Pencil, Plane, Plus, Search, Unlink, X } from "lucide-react";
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
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage } from "@/lib/api-client";
import { formatCurrency, formatDate, formatDateLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Transaction, Trip } from "@/shared/types";

type Expense = Transaction;
type Income = Transaction;

interface TripDetailProps {
  tripId: string;
}

/** What `GET /api/trips/:id` answers: one list, split by type for display. */
interface TripData {
  trip: Trip;
  transactions: Transaction[];
}

type LinkDialogMode = "expenses" | "income" | null;

/**
 * The Tailwind v4 design tokens are complete oklch colours, so they are used
 * bare. Wrapping one as `hsl(var(--chart-2))` yields `hsl(oklch(...))`, which
 * is invalid CSS and paints black -- the donut used to render as a black ring.
 * Both palettes are defined in `global.css`, so dark mode follows for free.
 */
const COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

/** Recharts' default tooltip is hardcoded white, which fights dark mode. */
const tooltipContentStyle = {
  backgroundColor: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: "6px",
};
const tooltipLabelStyle = { color: "var(--foreground)" };

// Separate LinkDialog component for better organization
interface LinkDialogProps {
  isOpen: boolean;
  onClose: () => void;
  mode: LinkDialogMode;
  availableItems: Expense[] | Income[];
  selectedIds: string[];
  onToggleSelection: (id: string) => void;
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
        <div className="border-b bg-background px-6 pt-6 pb-4">
          <DialogHeader className="space-y-2">
            <div className="flex items-center justify-between">
              <DialogTitle>{title}</DialogTitle>
              <button
                onClick={onClose}
                className="rounded-full p-1 transition-colors hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          {/* Fixed Search Bar */}
          <div className="relative mt-4">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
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
            <p className="py-8 text-center text-muted-foreground">
              {searchQuery ? "No matching items found." : emptyMessage}
            </p>
          ) : (
            <div className="space-y-2">
              {filteredItems.map((item) => {
                const date = isExpense ? (item as Expense).date : (item as Income).date;
                return (
                  <div
                    key={item.id}
                    className="flex items-center space-x-3 rounded-lg border p-3 transition-colors hover:bg-muted/50"
                  >
                    <Checkbox
                      checked={selectedIds.includes(item.id)}
                      onCheckedChange={() => onToggleSelection(item.id)}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{item.description}</p>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Badge variant="secondary">{item.category}</Badge>
                        <span>{formatDate(date)}</span>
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
        <div className="flex justify-end gap-2 border-t bg-background px-6 py-4">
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

interface EditTripDialogProps {
  isOpen: boolean;
  trip: Trip;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Editing a trip after creation.
 *
 * `PATCH /api/trips/:id` has always existed but nothing called it, so a trip
 * created without dates showed two bare calendar icons on this page forever.
 * The fields mirror the create dialog in `TripsGrid`.
 */
function EditTripDialog({ isOpen, trip, onClose, onSaved }: EditTripDialogProps) {
  const [title, setTitle] = useState(trip.title);
  const [description, setDescription] = useState(trip.description ?? "");
  const [coverPhotoUrl, setCoverPhotoUrl] = useState(trip.coverPhotoUrl ?? "");
  const [startDate, setStartDate] = useState(trip.startDate ?? "");
  const [endDate, setEndDate] = useState(trip.endDate ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reopening after a save must show the stored values, not the ones this
  // component happened to mount with.
  useEffect(() => {
    if (!isOpen) return;
    setTitle(trip.title);
    setDescription(trip.description ?? "");
    setCoverPhotoUrl(trip.coverPhotoUrl ?? "");
    setStartDate(trip.startDate ?? "");
    setEndDate(trip.endDate ?? "");
    setError(null);
  }, [isOpen, trip]);

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSaving(true);
    setError(null);
    try {
      await api.patch(`/api/trips/${trip.id}`, {
        title: title.trim(),
        description: description.trim() || null,
        coverPhotoUrl: coverPhotoUrl.trim() || null,
        startDate: startDate || null,
        endDate: endDate || null,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Could not save those changes"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Edit Trip</DialogTitle>
          <DialogDescription>Update the trip details, cover photo and dates.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="space-y-2">
            <Label htmlFor="edit-trip-title">Trip Title *</Label>
            <Input
              id="edit-trip-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-trip-description">Description</Label>
            <Textarea
              id="edit-trip-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-trip-cover">Cover Photo URL</Label>
            <Input
              id="edit-trip-cover"
              value={coverPhotoUrl}
              onChange={(e) => setCoverPhotoUrl(e.target.value)}
              placeholder="https://example.com/photo.jpg"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="edit-trip-start">Start Date</Label>
              <Input
                id="edit-trip-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-trip-end">End Date</Label>
              <Input
                id="edit-trip-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TripDetail({ tripId }: TripDetailProps) {
  const [data, setData] = useState<TripData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [linkDialogMode, setLinkDialogMode] = useState<LinkDialogMode>(null);
  const [availableTransactions, setAvailableTransactions] = useState<{
    expenses: Expense[];
    incomes: Income[];
  }>({ expenses: [], incomes: [] });
  const [selectedExpenses, setSelectedExpenses] = useState<string[]>([]);
  const [selectedIncomes, setSelectedIncomes] = useState<string[]>([]);
  const [isLinking, setIsLinking] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const { confirm, dialogProps } = useConfirm();

  const fetchTripData = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      setData(await api.get<TripData>(`/api/trips/${tripId}`));
    } catch (err) {
      setError(errorMessage(err, "Failed to fetch trip data"));
    } finally {
      setIsLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    fetchTripData();
  }, [fetchTripData]);

  const fetchAvailableTransactions = useCallback(async () => {
    try {
      // The list answers `{ data, total, page, ... }`, which the client does
      // not unwrap. Newest first, one full page per type.
      const listOf = (type: "expense" | "income") =>
        api.get<{ data: Transaction[] }>("/api/transactions", {
          type,
          perPage: 100,
          sortBy: "date",
          sortOrder: "desc",
        });
      const [expensesPage, incomesPage] = await Promise.all([listOf("expense"), listOf("income")]);

      // Anything already on the trip is not offered again.
      const linked = new Set(data?.trip.transactionIds ?? []);

      setAvailableTransactions({
        expenses: expensesPage.data.filter((e: Expense) => !linked.has(e.id)),
        incomes: incomesPage.data.filter((i: Income) => !linked.has(i.id)),
      });
    } catch (err) {
      console.error("Error fetching available transactions:", err);
    }
  }, [data?.trip.transactionIds]);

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
      const transactionIds = linkDialogMode === "expenses" ? selectedExpenses : selectedIncomes;
      if (transactionIds.length) {
        // One request for the whole selection: the route takes an array, and
        // re-attaching something already on the trip is a no-op.
        await api.post(`/api/trips/${tripId}/transactions`, { transactionIds });
      }

      setSelectedExpenses([]);
      setSelectedIncomes([]);
      setLinkDialogMode(null);
      fetchTripData();
    } catch (err) {
      setError(errorMessage(err, "Could not add those to the trip"));
    } finally {
      setIsLinking(false);
    }
  };

  const handleToggleExpense = (id: string) => {
    setSelectedExpenses((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const handleToggleIncome = (id: string) => {
    setSelectedIncomes((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const handleUnlinkTransaction = async (transactionId: string) => {
    // Every other destructive action asks first; this one used to drop the link
    // on a single stray click with nothing to undo it.
    const ok = await confirm({
      title: "Remove this from the trip?",
      description: "The transaction itself is kept -- only its link to this trip is removed.",
      confirmLabel: "Remove",
      destructive: true,
    });
    if (!ok) return;

    try {
      await api.delete(`/api/trips/${tripId}/transactions`, {
        transactionIds: [transactionId],
      });
      fetchTripData();
    } catch (err) {
      setError(errorMessage(err, "Could not remove that from the trip"));
    }
  };

  // Calculate statistics
  const stats = useMemo(() => {
    if (!data) return null;

    const expenses = data.transactions.filter((t) => t.type === "expense");
    const incomes = data.transactions.filter((t) => t.type === "income");
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const totalIncome = incomes.reduce((sum, i) => sum + i.amount, 0);
    const netAmount = totalIncome - totalExpenses;

    // Group expenses by category
    const expensesByCategory = expenses.reduce(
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
    const expensesByDate = expenses.reduce(
      (acc, expense) => {
        const date = expense.date;
        acc[date] = (acc[date] || 0) + expense.amount;
        return acc;
      },
      {} as Record<string, number>,
    );

    const timelineData = Object.entries(expensesByDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, amount]) => ({
        date: formatDateLabel(date, "days"),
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

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4">
        <a
          href="/dashboard/trips"
          className="mb-4 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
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

  const { trip } = data;
  const expenses = data.transactions.filter((t) => t.type === "expense");
  const incomes = data.transactions.filter((t) => t.type === "income");

  return (
    <div className="min-h-screen bg-background">
      {/* Full-screen Header with Cover Image */}
      <div className="relative h-[50vh] min-h-[400px] w-full overflow-hidden">
        {/* Background Image */}
        {trip.coverPhotoUrl ? (
          <img
            src={trip.coverPhotoUrl}
            alt={trip.title}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/30 to-primary/10">
            <Plane className="h-24 w-24 text-primary/30" />
          </div>
        )}

        {/* Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/10" />

        {/* Header Content */}
        <div className="absolute inset-0 flex flex-col justify-between p-6 sm:p-8">
          {/* Back Button */}
          <div className="flex items-center justify-between gap-2">
            <a
              href="/dashboard/trips"
              className="inline-flex items-center rounded-full bg-black/20 px-4 py-2 text-sm text-white/90 backdrop-blur-sm transition-colors hover:bg-black/30 hover:text-white"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Trips
            </a>
            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              aria-label="Edit trip"
              className="inline-flex items-center rounded-full bg-black/20 px-4 py-2 text-sm text-white/90 backdrop-blur-sm transition-colors hover:bg-black/30 hover:text-white"
            >
              <Pencil className="mr-2 h-4 w-4" />
              Edit Trip
            </button>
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
                <p className="mb-1 text-sm text-muted-foreground">Start Date</p>
                <p className="flex items-center gap-1 font-medium">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  {formatDate(trip.startDate)}
                </p>
              </div>
              <div>
                <p className="mb-1 text-sm text-muted-foreground">End Date</p>
                <p className="flex items-center gap-1 font-medium">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  {formatDate(trip.endDate)}
                </p>
              </div>
              <div>
                <p className="mb-1 text-sm text-muted-foreground">Expenses</p>
                <p className="font-medium text-red-500">
                  {formatCurrency(stats?.totalExpenses ?? 0)}
                </p>
              </div>
              <div>
                <p className="mb-1 text-sm text-muted-foreground">Income</p>
                <p className="font-medium text-green-500">
                  {formatCurrency(stats?.totalIncome ?? 0)}
                </p>
              </div>
            </div>

            {/* Net Amount */}
            <div className="mt-4 border-t pt-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Net Amount</span>
                <span
                  className={cn(
                    "text-xl font-bold",
                    stats && stats.netAmount >= 0 ? "text-green-500" : "text-red-500",
                  )}
                >
                  {formatCurrency(stats?.netAmount ?? 0)}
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
                      {/* An explicit pixel height: with height="100%" recharts
                          measures -1 on the first render and warns. */}
                      <ResponsiveContainer width="100%" height={256} minWidth={0}>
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
                          <Tooltip
                            contentStyle={tooltipContentStyle}
                            labelStyle={tooltipLabelStyle}
                            formatter={(value) => formatCurrency(Number(value ?? 0))}
                          />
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
                        <ResponsiveContainer width="100%" height={256} minWidth={0}>
                          <BarChart data={stats.timelineData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="date" />
                            <YAxis
                              tickFormatter={(value) =>
                                formatCurrency(Number(value ?? 0), { decimals: false })
                              }
                            />
                            <Tooltip
                              contentStyle={tooltipContentStyle}
                              labelStyle={tooltipLabelStyle}
                              formatter={(value) => formatCurrency(Number(value ?? 0))}
                            />
                            {/* Named, or the tooltip reads the raw series key. */}
                            <Bar dataKey="amount" name="Spent" fill="var(--primary)" />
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
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Badge variant="secondary">{expense.category}</Badge>
                          <span>{formatDate(expense.date)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-semibold text-red-500">
                          {formatCurrency(expense.amount)}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleUnlinkTransaction(expense.id)}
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
                      {formatCurrency(stats?.totalExpenses ?? 0)}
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
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Badge variant="secondary">{income.category}</Badge>
                          <span>{formatDate(income.date)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-semibold text-green-500">
                          {formatCurrency(income.amount)}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleUnlinkTransaction(income.id)}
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
                      {formatCurrency(stats?.totalIncome ?? 0)}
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

      <EditTripDialog
        isOpen={isEditOpen}
        trip={trip}
        onClose={() => setIsEditOpen(false)}
        onSaved={fetchTripData}
      />

      <ConfirmDialog {...dialogProps} />
    </div>
  );
}
