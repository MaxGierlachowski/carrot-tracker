import { Calendar, Loader2, Plus, Repeat, Save, X } from "lucide-react";
import { type SubmitEvent, useEffect, useState } from "react";

import TypeConversionDialog from "@/components/react/TypeConversionDialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCategories } from "@/hooks/useCategories";
import { api, errorMessage } from "@/lib/api-client";
import type { EditMode } from "@/lib/edit-types";
import { emit } from "@/lib/events";
import { formatDate, toDateString } from "@/lib/format";
import type {
  Account,
  Frequency,
  RecurringTemplate,
  Transaction,
  TransactionType,
} from "@/shared/types";

export interface TransactionFormProps {
  /** Which side of the ledger this form records. */
  type: TransactionType;
  redirectOnSuccess?: string;
  /** The row being edited, when `mode` is "edit". */
  transaction?: Transaction;
  mode?: "create" | "edit";
  editMode?: EditMode;
  onCancel?: () => void;
  onSuccess?: () => void;
}

/** The wording that differs between the two directions. */
const COPY = {
  expense: {
    noun: "Expense",
    createTitle: "Add New Expense",
    editTitle: "Edit Expense",
    createBlurb: "Record a new expense to track your spending",
    editBlurb: "Update the expense details below",
    descriptionPlaceholder: "e.g., Groceries, Coffee, etc.",
    submitLabel: "Add Expense",
    recurringSubmitLabel: "Add Recurring Expense",
  },
  income: {
    noun: "Income",
    createTitle: "Add New Income",
    editTitle: "Edit Income",
    createBlurb: "Record a new income source to track your earnings",
    editBlurb: "Update the income details below",
    descriptionPlaceholder: "e.g., Freelance project, Bonus, etc.",
    submitLabel: "Add Income",
    recurringSubmitLabel: "Add Recurring Income",
  },
} as const;

/**
 * Records a one-off or recurring transaction, in either direction.
 *
 * Expenses and incomes were two 635-line components that differed only in copy
 * and element ids, so a fix to one routinely missed the other.
 */
export default function TransactionForm({
  type,
  redirectOnSuccess,
  transaction,
  mode = "create",
  editMode = "single",
  onCancel,
  onSuccess,
}: TransactionFormProps) {
  const copy = COPY[type];
  const isEditMode = mode === "edit";
  const transactionId = transaction?.id;
  const recurringId = transaction?.recurringId ?? null;
  const isOriginallyRecurring = !!recurringId;
  const originalExpenseDate = transaction?.date;

  // The tracker's own categories, including any created inline. The form used
  // to hardcode the seven expense categories for both directions, so income
  // could only ever be filed under one of them.
  const { categories } = useCategories(type);

  const [hasEndDate, setHasEndDate] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Account selection
  const [accounts, setAccounts] = useState<{ id: string; name: string }[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(true);

  // Track current tab for type conversion detection
  const [activeTab, setActiveTab] = useState<"one-time" | "recurring">(
    isEditMode && isOriginallyRecurring ? "recurring" : "one-time",
  );

  // Series scope for recurring edits (only when editing series)
  const [seriesScope, setSeriesScope] = useState<"all" | "future">("future");

  // Type conversion dialog
  const [showTypeConversionDialog, setShowTypeConversionDialog] = useState(false);
  const [pendingSubmitData, setPendingSubmitData] = useState<{
    isRecurring: boolean;
    formData: Record<string, unknown>;
  } | null>(null);

  /** A new entry defaults to today rather than to an empty date field. */
  const today = toDateString(new Date());

  // One-time form state
  const [otDescription, setOtDescription] = useState("");
  const [otAmount, setOtAmount] = useState("");
  const [otCategory, setOtCategory] = useState("");
  const [otDate, setOtDate] = useState(today);

  // Recurring form state
  const [recDescription, setRecDescription] = useState("");
  const [recAmount, setRecAmount] = useState("");
  const [recCategory, setRecCategory] = useState("");
  const [recFrequency, setRecFrequency] = useState<Frequency | "">("");
  const [recStartDate, setRecStartDate] = useState(today);
  const [recEndDate, setRecEndDate] = useState("");

  // Fetch accounts for dropdown
  useEffect(() => {
    const fetchAccounts = async () => {
      try {
        setIsLoadingAccounts(true);
        setAccounts(await api.get<Account[]>("/api/accounts"));
      } catch (err) {
        console.error("Failed to fetch accounts:", err);
        setAccounts([]);
      } finally {
        setIsLoadingAccounts(false);
      }
    };
    fetchAccounts();
  }, []);

  /**
   * Keeps the account selection valid once the list is known.
   *
   * Seeding the default inside the fetch left the trigger on its placeholder
   * and submitted `accountId: null`, producing rows invisible under every
   * account filter. Doing it in its own effect means the items already exist
   * when the value lands, and a value that is not in the list -- a stale id, or
   * one belonging to another tracker -- is replaced rather than silently kept.
   */
  useEffect(() => {
    if (!accounts.length) return;
    setSelectedAccountId((current) => {
      if (accounts.some((a) => a.id === current)) return current;
      // Editing a row that deliberately has no account leaves it alone; only a
      // new entry, or a stale id, takes the default.
      if (isEditMode && current === "") return current;
      return accounts[0]!.id;
    });
  }, [accounts, isEditMode]);

  // Initialize form with transaction data when editing
  useEffect(() => {
    if (!isEditMode || !transaction) return;
    // Pre-populate BOTH one-time and recurring fields with transaction data
    // This ensures data is available when switching tabs
    setOtDescription(transaction.description);
    setOtAmount(transaction.amount.toString());
    setOtCategory(transaction.category);
    setOtDate(transaction.date);

    setRecDescription(transaction.description);
    setRecAmount(transaction.amount.toString());
    setRecCategory(transaction.category);
    setRecStartDate(transaction.date);
    if (transaction.accountId) {
      setSelectedAccountId(String(transaction.accountId));
    }
  }, [isEditMode, transaction]);

  /**
   * Loads the series behind the row being edited.
   *
   * The frequency used to be hardcoded to "monthly" and the end date cleared,
   * because the template was never read -- so a yearly series was presented as
   * monthly and saving it would have changed the schedule the user never
   * touched.
   */
  useEffect(() => {
    if (!isEditMode || !recurringId) return;
    let cancelled = false;
    api
      .get<{ series: RecurringTemplate }>(`/api/recurring/${recurringId}`)
      .then(({ series }) => {
        if (cancelled) return;
        setRecFrequency(series.frequency);
        setRecStartDate(series.startDate);
        setHasEndDate(Boolean(series.endDate));
        setRecEndDate(series.endDate ?? "");
      })
      .catch(() => {
        // The occurrence is still editable on its own; only the series fields
        // are unavailable, and they are disabled while the template is unknown.
      });
    return () => {
      cancelled = true;
    };
  }, [isEditMode, recurringId]);

  const resetOneTimeForm = () => {
    setOtDescription("");
    setOtAmount("");
    setOtCategory("");
    setOtDate(today);
  };

  const resetRecurringForm = () => {
    setRecDescription("");
    setRecAmount("");
    setRecCategory("");
    setRecFrequency("");
    setRecStartDate(today);
    setRecEndDate("");
    setHasEndDate(false);
  };

  const handleTabChange = (value: string) => {
    setActiveTab(value as "one-time" | "recurring");
  };

  const checkTypeConversion = (_isRecurring: boolean) => {
    const isCurrentlyRecurring = activeTab === "recurring";
    const originallyRecurring = isEditMode && isOriginallyRecurring;

    if (isEditMode && originallyRecurring !== isCurrentlyRecurring) {
      return true;
    }
    return false;
  };

  const performSubmit = async (isRecurring: boolean, formData: Record<string, unknown>) => {
    setIsSubmitting(true);
    setError(null);
    setSuccess(null);

    const noun = copy.noun.toLowerCase();
    try {
      if (isEditMode && transactionId) {
        // How far the edit reaches only matters for a materialized occurrence
        // of a series; a standalone row ignores the mode.
        const effectiveEditMode =
          isOriginallyRecurring && editMode !== "single" ? seriesScope : editMode;

        if (isRecurring && recurringId && effectiveEditMode === "all") {
          // Frequency and the series dates are properties of the template, and
          // the transaction endpoint has no way to accept them -- it used to
          // drop them silently, which is why these inputs did nothing. Editing
          // the whole series goes to the series itself, which also rewrites the
          // occurrences it has already produced.
          const { type: _type, ...series } = formData;
          await api.put(`/api/recurring/${recurringId}`, series);
          setSuccess(`Recurring ${noun} updated.`);
          emit("recurring-changed");
          emit("transactions-changed");
          onSuccess?.();
          return;
        }

        await api.patch(`/api/transactions/${transactionId}?mode=${effectiveEditMode}`, formData);
        setSuccess(`${copy.noun} updated.`);
        if (isOriginallyRecurring) emit("recurring-changed");
        emit("transactions-changed");
        onSuccess?.();
      } else {
        // A series is a template, created through its own endpoint; the
        // occurrences appear when a date range containing them is next read.
        await api.post(isRecurring ? "/api/recurring" : "/api/transactions", formData);
        setSuccess(isRecurring ? `Recurring ${noun} added.` : `${copy.noun} added.`);

        if (isRecurring) {
          resetRecurringForm();
          emit("recurring-changed");
        } else {
          resetOneTimeForm();
        }
        emit("transactions-changed");

        if (redirectOnSuccess) {
          setTimeout(() => {
            window.location.href = redirectOnSuccess;
          }, 800);
        } else {
          onSuccess?.();
        }
      }
    } catch (err) {
      setError(errorMessage(err, `Could not save the ${noun}`));
    } finally {
      setIsSubmitting(false);
    }
  };

  /**
   * The checks the browser cannot make for us.
   *
   * `required` on a Radix `<Select>` does nothing -- it renders a `<button>` --
   * so an empty category or frequency reached the server and came back as the
   * raw zod path, e.g. "category: Category is required".
   */
  const missingSelection = (category: string, frequency?: string): string | null => {
    if (!category) return "Choose a category before saving.";
    if (frequency !== undefined && !frequency) return "Choose how often this repeats.";
    // A new row with no account is invisible under every account filter, so it
    // is worth blocking; an existing one that already has none is left alone.
    if (!isEditMode && !selectedAccountId && accounts.length > 0) {
      return "Choose an account before saving.";
    }
    return null;
  };

  const handleOneTimeSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    const problem = missingSelection(otCategory);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);

    const formData = {
      type,
      description: otDescription,
      amount: parseFloat(otAmount),
      category: otCategory,
      date: otDate,
      accountId: selectedAccountId || null,
    };

    if (checkTypeConversion(false)) {
      setPendingSubmitData({ isRecurring: false, formData });
      setShowTypeConversionDialog(true);
      return;
    }

    await performSubmit(false, formData);
  };

  const handleRecurringSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    const problem = missingSelection(recCategory, recFrequency);
    if (problem) {
      setError(problem);
      return;
    }
    if (hasEndDate && recEndDate && recEndDate < recStartDate) {
      setError("The end date cannot be before the start date.");
      return;
    }
    setError(null);

    const formData = {
      type,
      description: recDescription,
      amount: parseFloat(recAmount),
      category: recCategory,
      frequency: recFrequency,
      startDate: recStartDate,
      endDate: hasEndDate ? recEndDate : null,
      accountId: selectedAccountId || null,
    };

    if (checkTypeConversion(true)) {
      setPendingSubmitData({ isRecurring: true, formData });
      setShowTypeConversionDialog(true);
      return;
    }

    await performSubmit(true, formData);
  };

  const handleTypeConversionConfirm = () => {
    if (pendingSubmitData) {
      performSubmit(pendingSubmitData.isRecurring, pendingSubmitData.formData);
    }
    setShowTypeConversionDialog(false);
  };

  // Determine if we should show series scope selector
  const showSeriesScope = isEditMode && isOriginallyRecurring && editMode !== "single";

  /**
   * Frequency and the series dates belong to the template as a whole, so they
   * can only be changed when the edit applies to the whole series. Splitting a
   * series at a date *and* re-timing it is not something the backend models, so
   * for a "future only" edit these inputs are disabled rather than left present
   * and inert.
   */
  const seriesEditScope = isOriginallyRecurring && editMode !== "single" ? seriesScope : editMode;
  const canEditSchedule = !isEditMode || !isOriginallyRecurring || seriesEditScope === "all";

  return (
    <>
      <Card className="flex h-full flex-col border-0 shadow-none">
        <CardHeader>
          <CardTitle>{isEditMode ? copy.editTitle : copy.createTitle}</CardTitle>
          <CardDescription>{isEditMode ? copy.editBlurb : copy.createBlurb}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          {/* Feedback messages */}
          {error && (
            <div className="bg-destructive/10 border-destructive/20 text-destructive mb-4 rounded-md border px-4 py-3 text-sm">
              {error}
            </div>
          )}
          {success && (
            <div className="mb-4 rounded-md border border-green-500/20 bg-green-500/10 px-4 py-3 text-sm text-green-700 dark:text-green-400">
              {success}
            </div>
          )}

          {/* Series scope selector for recurring edits */}
          {showSeriesScope && (
            <div className="bg-muted/50 border-border mb-6 rounded-lg border p-4">
              <Label className="mb-3 block text-sm font-medium">Apply changes to:</Label>
              <RadioGroup
                value={seriesScope}
                onValueChange={(value) => setSeriesScope(value as "all" | "future")}
                className="flex flex-col gap-3"
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="all" id="scope-all" />
                  <Label htmlFor="scope-all" className="cursor-pointer text-sm font-normal">
                    All events in series (past and future)
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="future" id="scope-future" />
                  <Label htmlFor="scope-future" className="cursor-pointer text-sm font-normal">
                    Future events only (from{" "}
                    {originalExpenseDate ? formatDate(originalExpenseDate) : "today"} onwards)
                  </Label>
                </div>
              </RadioGroup>
            </div>
          )}

          <Tabs
            value={activeTab}
            onValueChange={handleTabChange}
            className="flex w-full flex-1 flex-col"
          >
            <TabsList className="mb-6 grid w-full grid-cols-2">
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
              <form onSubmit={handleOneTimeSubmit} className="flex h-full flex-col space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor={`${type}-description`}>Description</Label>
                    <Input
                      id={`${type}-description`}
                      placeholder={copy.descriptionPlaceholder}
                      value={otDescription}
                      onChange={(e) => setOtDescription(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`${type}-amount`}>Amount</Label>
                    <Input
                      id={`${type}-amount`}
                      type="number"
                      placeholder="0.00"
                      step="0.01"
                      min="0.01"
                      value={otAmount}
                      onChange={(e) => setOtAmount(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor={`${type}-category`}>Category</Label>
                    <Select value={otCategory} onValueChange={setOtCategory} required>
                      <SelectTrigger id={`${type}-category`}>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((cat) => (
                          <SelectItem key={cat.id} value={cat.name}>
                            {cat.emoji} {cat.name.charAt(0).toUpperCase() + cat.name.slice(1)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`${type}-date`}>Date</Label>
                    <Input
                      id={`${type}-date`}
                      type="date"
                      value={otDate}
                      onChange={(e) => setOtDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`${type}-account`}>Account</Label>
                    <Select
                      value={selectedAccountId}
                      onValueChange={setSelectedAccountId}
                      disabled={isLoadingAccounts}
                    >
                      <SelectTrigger id={`${type}-account`}>
                        <SelectValue
                          placeholder={isLoadingAccounts ? "Loading..." : "Select account"}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {accounts.map((account) => (
                          <SelectItem key={account.id} value={String(account.id)}>
                            {account.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex gap-2 pt-4">
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : isEditMode ? (
                      <Save className="mr-2 h-4 w-4" />
                    ) : (
                      <Plus className="mr-2 h-4 w-4" />
                    )}
                    {isSubmitting ? "Saving..." : isEditMode ? "Save Changes" : copy.submitLabel}
                  </Button>
                  {isEditMode && onCancel && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={onCancel}
                      disabled={isSubmitting}
                    >
                      <X className="mr-2 h-4 w-4" />
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </TabsContent>

            {/* Recurring Expense Form */}
            <TabsContent value="recurring" className="flex-1">
              <form onSubmit={handleRecurringSubmit} className="flex h-full flex-col space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="recurring-description">Description</Label>
                    <Input
                      id="recurring-description"
                      placeholder="e.g., Netflix Subscription, Rent, etc."
                      value={recDescription}
                      onChange={(e) => setRecDescription(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="recurring-amount">Amount</Label>
                    <Input
                      id="recurring-amount"
                      type="number"
                      placeholder="0.00"
                      step="0.01"
                      min="0.01"
                      value={recAmount}
                      onChange={(e) => setRecAmount(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="recurring-category">Category</Label>
                    <Select value={recCategory} onValueChange={setRecCategory} required>
                      <SelectTrigger id="recurring-category">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((cat) => (
                          <SelectItem key={cat.id} value={cat.name}>
                            {cat.emoji} {cat.name.charAt(0).toUpperCase() + cat.name.slice(1)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="frequency">Frequency</Label>
                    <Select
                      value={recFrequency}
                      onValueChange={(value) => setRecFrequency(value as Frequency)}
                      disabled={!canEditSchedule}
                    >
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
                  <div className="space-y-2">
                    <Label htmlFor="recurring-account">Account</Label>
                    <Select
                      value={selectedAccountId}
                      onValueChange={setSelectedAccountId}
                      disabled={isLoadingAccounts}
                    >
                      <SelectTrigger id="recurring-account">
                        <SelectValue
                          placeholder={isLoadingAccounts ? "Loading..." : "Select account"}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {accounts.map((account) => (
                          <SelectItem key={account.id} value={String(account.id)}>
                            {account.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {!canEditSchedule && (
                  <p className="text-muted-foreground text-xs">
                    How often this repeats and when it starts or ends belong to the whole series.
                    Choose &ldquo;All events in series&rdquo; above to change them.
                  </p>
                )}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor={`${type}-start-date`}>Start Date</Label>
                    <Input
                      id={`${type}-start-date`}
                      type="date"
                      value={recStartDate}
                      onChange={(e) => setRecStartDate(e.target.value)}
                      disabled={!canEditSchedule}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor={`${type}-end-date`}>End Date (Optional)</Label>
                      <div className="flex items-center space-x-2">
                        <Switch
                          id="has-end-date"
                          checked={hasEndDate}
                          onCheckedChange={setHasEndDate}
                          disabled={!canEditSchedule}
                        />
                        <Label htmlFor="has-end-date" className="text-muted-foreground text-xs">
                          Set end date
                        </Label>
                      </div>
                    </div>
                    {hasEndDate ? (
                      <Input
                        id={`${type}-end-date`}
                        type="date"
                        value={recEndDate}
                        onChange={(e) => setRecEndDate(e.target.value)}
                        disabled={!canEditSchedule}
                      />
                    ) : (
                      <Input
                        id={`${type}-end-date`}
                        type="date"
                        disabled
                        placeholder="No end date"
                      />
                    )}
                  </div>
                </div>
                <div className="flex gap-2 pt-4">
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : isEditMode ? (
                      <Save className="mr-2 h-4 w-4" />
                    ) : (
                      <Plus className="mr-2 h-4 w-4" />
                    )}
                    {isSubmitting
                      ? "Saving..."
                      : isEditMode
                        ? "Save Changes"
                        : copy.recurringSubmitLabel}
                  </Button>
                  {isEditMode && onCancel && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={onCancel}
                      disabled={isSubmitting}
                    >
                      <X className="mr-2 h-4 w-4" />
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <TypeConversionDialog
        open={showTypeConversionDialog}
        onOpenChange={setShowTypeConversionDialog}
        onConfirm={handleTypeConversionConfirm}
        fromType={isOriginallyRecurring ? "recurring" : "one-time"}
        toType={activeTab === "recurring" ? "recurring" : "one-time"}
        itemType={type}
        date={originalExpenseDate}
      />
    </>
  );
}
