import { Calendar, Loader2, Plus, Repeat, Save, X } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";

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
import type { Tables } from "@/lib/database.types";
import type { EditMode } from "@/lib/edit-types";

import TypeConversionDialog from "./TypeConversionDialog";

type Income = Tables<"incomes">;

export interface IncomeFormProps {
  redirectOnSuccess?: string;
  // Edit mode props
  income?: Income;
  mode?: "create" | "edit";
  editMode?: EditMode;
  onCancel?: () => void;
  onSuccess?: () => void;
}

export default function IncomeForm({
  redirectOnSuccess,
  income,
  mode = "create",
  editMode = "single",
  onCancel,
  onSuccess,
}: IncomeFormProps) {
  const isEditMode = mode === "edit";
  const incomeId = income?.id;
  const isOriginallyRecurring = !!income?.recurring_income_id;
  const originalIncomeDate = income?.income_date;

  const [hasEndDate, setHasEndDate] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Account selection
  const [accounts, setAccounts] = useState<{ id: number; name: string }[]>([]);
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

  // One-time form state
  const [otDescription, setOtDescription] = useState("");
  const [otAmount, setOtAmount] = useState("");
  const [otCategory, setOtCategory] = useState("");
  const [otDate, setOtDate] = useState("");

  // Recurring form state
  const [recDescription, setRecDescription] = useState("");
  const [recAmount, setRecAmount] = useState("");
  const [recCategory, setRecCategory] = useState("");
  const [recFrequency, setRecFrequency] = useState("");
  const [recStartDate, setRecStartDate] = useState("");
  const [recEndDate, setRecEndDate] = useState("");

  // Fetch accounts for dropdown
  useEffect(() => {
    const fetchAccounts = async () => {
      try {
        setIsLoadingAccounts(true);
        const response = await fetch("/api/accounts");
        if (response.ok) {
          const data = await response.json();
          setAccounts(data.accounts || []);
          // Set default account only when creating (not editing)
          if (!isEditMode && data.accounts?.length > 0) {
            setSelectedAccountId(String(data.accounts[0].id));
          }
        }
      } catch (err) {
        console.error("Failed to fetch accounts:", err);
      } finally {
        setIsLoadingAccounts(false);
      }
    };
    fetchAccounts();
  }, [isEditMode]);

  // Initialize form with income data when editing
  useEffect(() => {
    if (isEditMode && income) {
      // Pre-populate BOTH one-time and recurring fields with income data
      // This ensures data is available when switching tabs
      setOtDescription(income.description);
      setOtAmount(income.amount.toString());
      setOtCategory(income.category);
      setOtDate(income.income_date);

      setRecDescription(income.description);
      setRecAmount(income.amount.toString());
      setRecCategory(income.category);
      setRecStartDate(income.income_date);
      // Note: frequency and end_date come from the template, which we'd need to fetch
      // For now, set defaults and let user adjust
      setRecFrequency("monthly");
      setHasEndDate(false);
      setRecEndDate("");
      // Set account if available
      if (income.account_id) {
        setSelectedAccountId(String(income.account_id));
      }
    }
  }, [isEditMode, income]);

  const resetOneTimeForm = () => {
    setOtDescription("");
    setOtAmount("");
    setOtCategory("");
    setOtDate("");
  };

  const resetRecurringForm = () => {
    setRecDescription("");
    setRecAmount("");
    setRecCategory("");
    setRecFrequency("");
    setRecStartDate("");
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

    try {
      if (isEditMode && incomeId) {
        // PUT request for edit
        const isTypeConversion = checkTypeConversion(isRecurring);
        const effectiveEditMode =
          isOriginallyRecurring && editMode !== "single" ? seriesScope : editMode;

        const response = await fetch(`/api/incomes/${incomeId}?mode=${effectiveEditMode}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...formData,
            convert_to_recurring: isTypeConversion && isRecurring,
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          setError(result.error || "Failed to update income");
          return;
        }

        setSuccess("Income updated successfully!");
        window.dispatchEvent(new CustomEvent("income-updated"));

        if (onSuccess) {
          onSuccess();
        }
      } else {
        // POST request for create
        const response = await fetch("/api/incomes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formData),
        });

        const result = await response.json();

        if (!response.ok) {
          setError(result.error || "Failed to create income");
          return;
        }

        setSuccess(
          isRecurring ? "Recurring income added successfully!" : "Income added successfully!",
        );

        if (isRecurring) {
          resetRecurringForm();
        } else {
          resetOneTimeForm();
        }

        window.dispatchEvent(new CustomEvent("income-created"));

        if (redirectOnSuccess) {
          setTimeout(() => {
            window.location.href = redirectOnSuccess;
          }, 1000);
        } else {
          setTimeout(() => setSuccess(null), 3000);
        }
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsSubmitting(false);
      setPendingSubmitData(null);
    }
  };

  const handleOneTimeSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const formData = {
      description: otDescription,
      amount: parseFloat(otAmount),
      category: otCategory,
      is_recurring: false,
      income_date: otDate,
      account_id: selectedAccountId ? parseInt(selectedAccountId, 10) : null,
    };

    if (checkTypeConversion(false)) {
      setPendingSubmitData({ isRecurring: false, formData });
      setShowTypeConversionDialog(true);
      return;
    }

    await performSubmit(false, formData);
  };

  const handleRecurringSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const formData = {
      description: recDescription,
      amount: parseFloat(recAmount),
      category: recCategory,
      is_recurring: true,
      frequency: recFrequency,
      start_date: recStartDate,
      end_date: hasEndDate ? recEndDate : null,
      income_date: isEditMode ? originalIncomeDate : recStartDate,
      account_id: selectedAccountId ? parseInt(selectedAccountId, 10) : null,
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

  return (
    <>
      <Card className="flex h-full flex-col border-0 shadow-none">
        <CardHeader>
          <CardTitle>{isEditMode ? "Edit Income" : "Add New Income"}</CardTitle>
          <CardDescription>
            {isEditMode
              ? "Update the income details below"
              : "Record a new income source to track your earnings"}
          </CardDescription>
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
                    {originalIncomeDate
                      ? new Date(originalIncomeDate + "T00:00:00").toLocaleDateString()
                      : "today"}{" "}
                    onwards)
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

            {/* One-time Income Form */}
            <TabsContent value="one-time" className="flex-1">
              <form onSubmit={handleOneTimeSubmit} className="flex h-full flex-col space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="income-description">Description</Label>
                    <Input
                      id="income-description"
                      placeholder="e.g., Freelance project, Bonus, etc."
                      value={otDescription}
                      onChange={(e) => setOtDescription(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="income-amount">Amount</Label>
                    <Input
                      id="income-amount"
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
                    <Label htmlFor="income-category">Category</Label>
                    <Select value={otCategory} onValueChange={setOtCategory} required>
                      <SelectTrigger id="income-category">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="salary">Salary</SelectItem>
                        <SelectItem value="freelance">Freelance</SelectItem>
                        <SelectItem value="investment">Investment</SelectItem>
                        <SelectItem value="rental">Rental</SelectItem>
                        <SelectItem value="business">Business</SelectItem>
                        <SelectItem value="gift">Gift</SelectItem>
                        <SelectItem value="refund">Refund</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="income-date">Date</Label>
                    <Input
                      id="income-date"
                      type="date"
                      value={otDate}
                      onChange={(e) => setOtDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="income-account">Account</Label>
                    <Select
                      value={selectedAccountId}
                      onValueChange={setSelectedAccountId}
                      disabled={isLoadingAccounts}
                    >
                      <SelectTrigger id="income-account">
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
                    {isSubmitting ? "Saving..." : isEditMode ? "Save Changes" : "Add Income"}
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

            {/* Recurring Income Form */}
            <TabsContent value="recurring" className="flex-1">
              <form onSubmit={handleRecurringSubmit} className="flex h-full flex-col space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="recurring-income-description">Description</Label>
                    <Input
                      id="recurring-income-description"
                      placeholder="e.g., Monthly Salary, Rental Income, etc."
                      value={recDescription}
                      onChange={(e) => setRecDescription(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="recurring-income-amount">Amount</Label>
                    <Input
                      id="recurring-income-amount"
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
                    <Label htmlFor="recurring-income-category">Category</Label>
                    <Select value={recCategory} onValueChange={setRecCategory} required>
                      <SelectTrigger id="recurring-income-category">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="salary">Salary</SelectItem>
                        <SelectItem value="freelance">Freelance</SelectItem>
                        <SelectItem value="investment">Investment</SelectItem>
                        <SelectItem value="rental">Rental</SelectItem>
                        <SelectItem value="business">Business</SelectItem>
                        <SelectItem value="gift">Gift</SelectItem>
                        <SelectItem value="refund">Refund</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="income-frequency">Frequency</Label>
                    <Select value={recFrequency} onValueChange={setRecFrequency} required>
                      <SelectTrigger id="income-frequency">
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
                    <Label htmlFor="recurring-income-account">Account</Label>
                    <Select
                      value={selectedAccountId}
                      onValueChange={setSelectedAccountId}
                      disabled={isLoadingAccounts}
                    >
                      <SelectTrigger id="recurring-income-account">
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
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="income-start-date">Start Date</Label>
                    <Input
                      id="income-start-date"
                      type="date"
                      value={recStartDate}
                      onChange={(e) => setRecStartDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="income-end-date">End Date (Optional)</Label>
                      <div className="flex items-center space-x-2">
                        <Switch
                          id="income-has-end-date"
                          checked={hasEndDate}
                          onCheckedChange={setHasEndDate}
                        />
                        <Label
                          htmlFor="income-has-end-date"
                          className="text-muted-foreground text-xs"
                        >
                          Set end date
                        </Label>
                      </div>
                    </div>
                    {hasEndDate ? (
                      <Input
                        id="income-end-date"
                        type="date"
                        value={recEndDate}
                        onChange={(e) => setRecEndDate(e.target.value)}
                      />
                    ) : (
                      <Input id="income-end-date" type="date" disabled placeholder="No end date" />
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
                        : "Add Recurring Income"}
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
        itemType="income"
        date={originalIncomeDate}
      />
    </>
  );
}
