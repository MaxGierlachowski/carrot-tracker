import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  TrendingDown,
  TrendingUp,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { formatCurrency, formatDate } from "@/lib/format";
import type {
  ColumnMapping as ColumnMappingType,
  MerchantPreview,
  ParsedTransaction,
} from "@/lib/parsers/types";
import { cn } from "@/lib/utils";
import type { Account } from "@/shared/types";

import ColumnMapping from "./ColumnMapping";
import MerchantIcon from "./MerchantIcon";

interface ParseError {
  row: number;
  column?: string;
  message: string;
  rawData?: string;
}

/** An existing transaction a statement row was matched to. */
interface MatchedTransaction {
  id: string;
  description: string;
  amount: number;
  date: string;
  category: string;
}

/** A statement row paired with the transaction it appears to be. */
interface StatementMatch {
  csvTransaction: ParsedTransaction;
  type: "expense" | "income";
  matched: MatchedTransaction | null;
  confidence: number;
  suggestedCategory?: string;
  merchant?: MerchantPreview & { domain?: string | null };
  aiConfidence?: number;
  aiReason?: string;
}

/** A statement row with no counterpart, flattened for the review table. */
type NewTransaction = Omit<ParsedTransaction, "merchant"> & {
  suggestedCategory?: string;
  merchant?: MerchantPreview & { domain?: string | null };
  aiConfidence?: number;
};

interface ProcessingResults {
  totalTransactions: number;
  matched: StatementMatch[];
  newExpenses: NewTransaction[];
  newIncomes: NewTransaction[];
  errors: ParseError[];
  detectedMapping?: ColumnMappingType;
  aiEnabled?: boolean;
}

/** Shape returned by POST /api/statements/upload. */
interface UploadResponse {
  totalTransactions: number;
  matched: StatementMatch[];
  unmatched: StatementMatch[];
  errors: ParseError[];
  aiEnabled?: boolean;
  /** Set when the file parsed to nothing and the columns have to be picked by hand. */
  requiresMapping?: boolean;
  headers?: string[];
  sampleRows?: Record<string, string>[];
  detectedMapping?: ColumnMappingType;
}

/**
 * Splits the single unmatched list the API returns back into the two the review
 * table renders, flattening each row so the table can read its fields directly.
 */
function toProcessingResults(
  response: UploadResponse,
  detectedMapping?: ColumnMappingType,
): ProcessingResults {
  const flatten = (row: StatementMatch): NewTransaction => ({
    ...row.csvTransaction,
    suggestedCategory: row.suggestedCategory,
    merchant: row.merchant,
    aiConfidence: row.aiConfidence,
  });
  return {
    totalTransactions: response.totalTransactions,
    matched: response.matched,
    newExpenses: response.unmatched.filter((r) => r.type === "expense").map(flatten),
    newIncomes: response.unmatched.filter((r) => r.type === "income").map(flatten),
    errors: response.errors ?? [],
    detectedMapping,
    aiEnabled: response.aiEnabled,
  };
}

interface BankStatementUploadProps {
  redirectOnSuccess?: string;
}

type UploadState =
  | { type: "idle" }
  | { type: "uploading" }
  | {
      type: "mapping";
      headers: string[];
      sampleRows: Record<string, string>[];
      detectedMapping?: ColumnMappingType;
      errors: ParseError[];
    }
  | { type: "processing" }
  | { type: "categorizing"; results: ProcessingResults }
  | { type: "review"; results: ProcessingResults }
  | { type: "saving" }
  | { type: "success"; created: number; updated: number };

export default function BankStatementUpload({ redirectOnSuccess }: BankStatementUploadProps = {}) {
  const [uploadState, setUploadState] = useState<UploadState>({ type: "idle" });
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedMatches, setSelectedMatches] = useState<Set<number>>(new Set());
  const [selectedNewExpenses, setSelectedNewExpenses] = useState<Set<string>>(new Set());
  const [selectedNewIncomes, setSelectedNewIncomes] = useState<Set<string>>(new Set());
  const [updateAmounts, setUpdateAmounts] = useState<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Account selection
  const [accounts, setAccounts] = useState<{ id: string; name: string }[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(true);

  // Fetch accounts for dropdown
  useEffect(() => {
    const fetchAccounts = async () => {
      try {
        setIsLoadingAccounts(true);
        {
          const data = await api.get<Account[]>("/api/accounts");
          setAccounts(data || []);
          // Set default account if available
          if (data.length > 0) {
            setSelectedAccountId(String(data[0].id));
          }
        }
      } catch (err) {
        console.error("Failed to fetch accounts:", err);
      } finally {
        setIsLoadingAccounts(false);
      }
    };
    fetchAccounts();
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (
      file &&
      (file.type === "text/csv" ||
        file.type === "application/vnd.ms-excel" ||
        file.name.endsWith(".csv"))
    ) {
      handleFile(file);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  /**
   * Posts the statement and returns what the route made of it.
   *
   * This stays on raw fetch rather than the api client: the body is multipart,
   * and the client forces a JSON content type onto every request that carries a
   * body, which would strip the boundary and leave the route with no file.
   */
  const uploadStatement = async (
    file: File,
    mapping?: ColumnMappingType,
  ): Promise<UploadResponse> => {
    const formData = new FormData();
    formData.append("file", file);
    if (mapping) {
      formData.append("columnMapping", JSON.stringify(mapping));
    }
    if (selectedAccountId) {
      formData.append("accountId", selectedAccountId);
    }

    const response = await fetch("/api/statements/upload", {
      method: "POST",
      body: formData,
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "Failed to process file");
    }
    return result.data as UploadResponse;
  };

  /**
   * Shows either the mapping screen or the review table.
   *
   * `mapping` is whatever was sent with the request, so a second pass that still
   * parses to nothing re-opens the mapping screen holding the user's own choices
   * instead of an empty form.
   */
  const applyUploadResult = (data: UploadResponse, mapping?: ColumnMappingType) => {
    if (data.requiresMapping) {
      setUploadState({
        type: "mapping",
        headers: data.headers ?? [],
        sampleRows: data.sampleRows ?? [],
        detectedMapping: data.detectedMapping ?? mapping,
        errors: data.errors ?? [],
      });
      return;
    }

    // Transition through the AI categorization loading state.
    const results = toProcessingResults(data, data.detectedMapping ?? mapping);
    setUploadState({ type: "categorizing", results });

    // Select all by default
    setSelectedMatches(new Set(results.matched.map((_, i) => i)));
    setSelectedNewExpenses(new Set(results.newExpenses.map((t) => `${t.date}-${t.description}`)));
    setSelectedNewIncomes(new Set(results.newIncomes.map((t) => `${t.date}-${t.description}`)));
  };

  const handleFile = async (file: File) => {
    setUploadedFile(file);
    setError(null);
    setUploadState({ type: "uploading" });

    try {
      applyUploadResult(await uploadStatement(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error. Please try again.");
      setUploadState({ type: "idle" });
    }
  };

  const handleMappingContinue = async (mapping: ColumnMappingType) => {
    if (!uploadedFile) return;

    setError(null);
    setUploadState({ type: "processing" });

    try {
      applyUploadResult(await uploadStatement(uploadedFile, mapping), mapping);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error. Please try again.");
      setUploadState({ type: "idle" });
    }
  };

  // Transition from "categorizing" to "review" after showing the loading state
  useEffect(() => {
    if (uploadState.type === "categorizing") {
      const timer = setTimeout(() => {
        setUploadState({ type: "review", results: uploadState.results });
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [uploadState]);

  const handleRemoveFile = () => {
    setUploadedFile(null);
    setUploadState({ type: "idle" });
    setError(null);
    setSelectedMatches(new Set());
    setSelectedNewExpenses(new Set());
    setSelectedNewIncomes(new Set());
    setUpdateAmounts(new Set());
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleAcceptMatches = async () => {
    if (uploadState.type !== "review") return;

    setUploadState({ type: "saving" });

    try {
      const results = uploadState.results;

      const selectedMatchRows = results.matched.filter((_, index) => selectedMatches.has(index));
      const key = (t: NewTransaction) => `${t.date}-${t.description}`;
      const selectedNewRows = [
        ...results.newExpenses
          .filter((t) => selectedNewExpenses.has(key(t)))
          .map((t) => ({ row: t, type: "expense" as const })),
        ...results.newIncomes
          .filter((t) => selectedNewIncomes.has(key(t)))
          .map((t) => ({ row: t, type: "income" as const })),
      ];

      let updated = 0;
      let created = 0;

      if (selectedMatchRows.length > 0) {
        const response = await fetch("/api/statements/accept-matches", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            matches: selectedMatchRows.map((row) => ({
              transactionId: row.matched!.id,
              description: row.csvTransaction.description,
              ...(updateAmounts.has(row.matched!.id)
                ? { amount: Math.abs(row.csvTransaction.amount) }
                : {}),
            })),
          }),
        });
        if (response.ok) {
          const result = await response.json();
          updated = result.data.updated ?? 0;
        }
      }

      if (selectedNewRows.length > 0) {
        const response = await fetch("/api/statements/add-new", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accountId: selectedAccountId || null,
            transactions: selectedNewRows.map(({ row, type }) => ({
              type,
              date: row.date,
              description: row.description,
              amount: Math.abs(row.amount),
              category: row.suggestedCategory || "other",
              categorySource: row.aiConfidence !== undefined ? "ai" : "keyword",
            })),
          }),
        });
        if (response.ok) {
          const result = await response.json();
          created = result.data.created ?? 0;
        }
      }

      // Dispatch events to refresh dashboard
      emit("transactions-changed");

      setUploadState({ type: "success", created, updated });

      if (redirectOnSuccess) {
        setTimeout(() => {
          window.location.href = redirectOnSuccess;
        }, 1500);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save transactions");
      setUploadState({ type: "review", results: uploadState.results });
    }
  };

  const toggleMatchSelection = (index: number) => {
    const newSet = new Set(selectedMatches);
    if (newSet.has(index)) {
      newSet.delete(index);
    } else {
      newSet.add(index);
    }
    setSelectedMatches(newSet);
  };

  const toggleNewExpenseSelection = (key: string) => {
    const newSet = new Set(selectedNewExpenses);
    if (newSet.has(key)) {
      newSet.delete(key);
    } else {
      newSet.add(key);
    }
    setSelectedNewExpenses(newSet);
  };

  const toggleNewIncomeSelection = (key: string) => {
    const newSet = new Set(selectedNewIncomes);
    if (newSet.has(key)) {
      newSet.delete(key);
    } else {
      newSet.add(key);
    }
    setSelectedNewIncomes(newSet);
  };

  const toggleUpdateAmount = (id: string) => {
    const newSet = new Set(updateAmounts);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setUpdateAmounts(newSet);
  };

  const totalSelected = selectedMatches.size + selectedNewExpenses.size + selectedNewIncomes.size;

  // Render different states
  if (uploadState.type === "mapping") {
    return (
      <ColumnMapping
        headers={uploadState.headers}
        sampleRows={uploadState.sampleRows}
        detectedMapping={uploadState.detectedMapping}
        errors={uploadState.errors}
        onContinue={handleMappingContinue}
      />
    );
  }

  if (uploadState.type === "success") {
    return (
      <Card>
        <CardContent className="pt-6 text-center">
          <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-green-500" />
          <h3 className="mb-2 text-lg font-semibold">Success!</h3>
          <p className="text-muted-foreground">
            {uploadState.created > 0 && `${uploadState.created} transactions added. `}
            {uploadState.updated > 0 && `${uploadState.updated} reconciled.`}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <CardTitle className="text-lg">Upload Bank Statement</CardTitle>
        <CardDescription className="text-xs">
          Upload CSV to match expenses and income
        </CardDescription>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col space-y-4">
        {error && (
          <div className="flex items-center gap-2 rounded-md border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <AlertCircle className="h-4 w-4" />
            {error}
          </div>
        )}

        {uploadState.type === "idle" && (
          <div className="space-y-4">
            {/* Account Selection */}
            <div className="space-y-2">
              <Label htmlFor="statement-account" className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-muted-foreground" />
                Target Account
              </Label>
              <Select
                value={selectedAccountId}
                onValueChange={setSelectedAccountId}
                disabled={isLoadingAccounts}
              >
                <SelectTrigger id="statement-account">
                  <SelectValue
                    placeholder={isLoadingAccounts ? "Loading accounts..." : "Select account"}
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
              <p className="text-xs text-muted-foreground">
                All imported transactions will be assigned to this account
              </p>
            </div>

            {/* File Upload */}
            <div
              role="button"
              tabIndex={0}
              aria-label="Choose a CSV file or drop one here"
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={cn(
                "cursor-pointer rounded-lg border-2 border-dashed p-4 text-center transition-colors hover:border-primary/50 hover:bg-muted/50",
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileSelect}
                className="hidden"
                aria-label="Upload CSV file"
              />
              <Upload className="mx-auto mb-3 h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-medium">Click or drag to upload</p>
                <p className="text-xs text-muted-foreground">CSV (MAX. 5MB)</p>
              </div>
            </div>
          </div>
        )}

        {(uploadState.type === "uploading" ||
          uploadState.type === "processing" ||
          uploadState.type === "saving" ||
          uploadState.type === "categorizing") && (
          <div className="rounded-lg border p-4 text-center">
            <Loader2
              className="mx-auto mb-3 h-8 w-8 animate-spin text-primary"
              aria-hidden="true"
            />
            <p className="text-sm font-medium">
              {uploadState.type === "uploading" && "Uploading..."}
              {uploadState.type === "processing" && "Processing transactions..."}
              {uploadState.type === "categorizing" && "Categorizing your transactions..."}
              {uploadState.type === "saving" && "Saving transactions..."}
            </p>
            {uploadState.type === "categorizing" && (
              <p className="mt-1 text-xs text-muted-foreground">
                AI is assigning categories to your transactions
              </p>
            )}
          </div>
        )}

        {uploadedFile && uploadState.type !== "idle" && uploadState.type !== "uploading" && (
          <div className="flex min-h-0 flex-1 flex-col space-y-3">
            <div className="flex shrink-0 items-center justify-between rounded-lg bg-muted p-3">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{uploadedFile.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(uploadedFile.size / 1024).toFixed(2)} KB
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 shrink-0"
                onClick={handleRemoveFile}
                aria-label="Remove file"
              >
                <X className="h-3 w-3" />
              </Button>
            </div>

            {uploadState.type === "review" && (
              <Tabs defaultValue="matched" className="flex min-h-0 w-full flex-1 flex-col">
                <TabsList className="grid h-8 w-full grid-cols-4">
                  <TabsTrigger value="matched" className="px-2 text-xs">
                    <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
                    Matched ({uploadState.results.matched.length})
                  </TabsTrigger>
                  <TabsTrigger value="expenses" className="px-2 text-xs">
                    <TrendingDown className="mr-1 h-3 w-3" aria-hidden="true" />
                    New Expenses ({uploadState.results.newExpenses.length})
                  </TabsTrigger>
                  <TabsTrigger value="incomes" className="px-2 text-xs">
                    <TrendingUp className="mr-1 h-3 w-3" aria-hidden="true" />
                    New Incomes ({uploadState.results.newIncomes.length})
                  </TabsTrigger>
                  <TabsTrigger value="errors" className="px-2 text-xs">
                    <AlertCircle className="mr-1 h-3 w-3" aria-hidden="true" />
                    Errors ({uploadState.results.errors.length})
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="matched" className="flex min-h-0 flex-1 flex-col space-y-3">
                  <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-[30px]">
                            <Checkbox
                              checked={selectedMatches.size === uploadState.results.matched.length}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedMatches(
                                    new Set(uploadState.results.matched.map((_, i) => i)),
                                  );
                                } else {
                                  setSelectedMatches(new Set());
                                }
                              }}
                            />
                          </TableHead>
                          <TableHead className="text-xs">Description</TableHead>
                          <TableHead className="text-xs">Amount</TableHead>
                          <TableHead className="text-xs">Type</TableHead>
                          <TableHead className="text-xs">Confidence</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {uploadState.results.matched.map((match, idx) => {
                          const matchedItem = match.matched;
                          const matchedId = matchedItem?.id;
                          return (
                            <TableRow key={idx}>
                              <TableCell>
                                <Checkbox
                                  checked={selectedMatches.has(idx)}
                                  onCheckedChange={() => toggleMatchSelection(idx)}
                                />
                              </TableCell>
                              <TableCell className="py-2 text-xs font-medium">
                                <div className="flex items-center gap-2">
                                  <MerchantIcon
                                    name={match.merchant?.name || match.csvTransaction.description}
                                    logoUrl={null}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <div
                                      className="max-w-[120px] truncate"
                                      title={match.csvTransaction.description}
                                    >
                                      {match.csvTransaction.description}
                                    </div>
                                    {match.merchant &&
                                      match.merchant.name !== match.csvTransaction.description && (
                                        <div className="max-w-[120px] truncate text-[10px] text-muted-foreground">
                                          → {match.merchant.name}
                                        </div>
                                      )}
                                  </div>
                                </div>
                                <div className="mt-0.5 text-xs text-muted-foreground">
                                  {formatDate(match.csvTransaction.date)}
                                </div>
                              </TableCell>
                              <TableCell className="py-2 text-xs">
                                {matchedItem && (
                                  <div className="space-y-1">
                                    <div
                                      className={cn(
                                        "text-muted-foreground line-through",
                                        matchedId && updateAmounts.has(matchedId) && "no-underline",
                                      )}
                                    >
                                      {formatCurrency(matchedItem.amount)}
                                    </div>
                                    {Math.abs(match.csvTransaction.amount) !==
                                      matchedItem.amount && (
                                      <div className="flex items-center gap-2">
                                        <span
                                          className={
                                            match.type === "income"
                                              ? "text-green-600"
                                              : "text-orange-600"
                                          }
                                        >
                                          {formatCurrency(match.csvTransaction.amount)}
                                        </span>
                                        {matchedId && (
                                          <Checkbox
                                            checked={updateAmounts.has(matchedId)}
                                            onCheckedChange={() => toggleUpdateAmount(matchedId)}
                                          />
                                        )}
                                        <span className="text-xs">Update</span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="py-2">
                                <Badge
                                  variant={match.type === "income" ? "default" : "secondary"}
                                  className="text-xs"
                                >
                                  {match.type === "income" ? "Income" : "Expense"}
                                </Badge>
                              </TableCell>
                              <TableCell className="py-2">
                                <Badge
                                  variant={match.confidence >= 90 ? "default" : "outline"}
                                  className="text-xs"
                                >
                                  {match.confidence}%
                                </Badge>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </TabsContent>

                <TabsContent value="expenses" className="flex min-h-0 flex-1 flex-col space-y-3">
                  <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-[30px]">
                            <Checkbox
                              checked={
                                selectedNewExpenses.size === uploadState.results.newExpenses.length
                              }
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedNewExpenses(
                                    new Set(
                                      uploadState.results.newExpenses.map(
                                        (t) => `${t.date}-${t.description}`,
                                      ),
                                    ),
                                  );
                                } else {
                                  setSelectedNewExpenses(new Set());
                                }
                              }}
                            />
                          </TableHead>
                          <TableHead className="text-xs">Description</TableHead>
                          <TableHead className="text-xs">Amount</TableHead>
                          <TableHead className="text-xs">Category</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {uploadState.results.newExpenses.map((transaction) => {
                          const key = `${transaction.date}-${transaction.description}`;
                          return (
                            <TableRow key={key}>
                              <TableCell>
                                <Checkbox
                                  checked={selectedNewExpenses.has(key)}
                                  onCheckedChange={() => toggleNewExpenseSelection(key)}
                                />
                              </TableCell>
                              <TableCell className="py-2 text-xs font-medium">
                                <div className="flex items-center gap-2">
                                  <MerchantIcon
                                    name={transaction.merchant?.name || transaction.description}
                                    logoUrl={null}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <div
                                      className="max-w-[120px] truncate"
                                      title={transaction.description}
                                    >
                                      {transaction.description}
                                    </div>
                                    {transaction.merchant &&
                                      transaction.merchant.name !== transaction.description && (
                                        <div className="max-w-[120px] truncate text-[10px] text-muted-foreground">
                                          → {transaction.merchant.name}
                                        </div>
                                      )}
                                  </div>
                                </div>
                                <div className="mt-0.5 text-xs text-muted-foreground">
                                  {formatDate(transaction.date)}
                                </div>
                              </TableCell>
                              <TableCell className="py-2 text-xs text-orange-600">
                                {formatCurrency(transaction.amount)}
                              </TableCell>
                              <TableCell className="py-2">
                                <div className="flex items-center gap-1.5">
                                  <Badge variant="outline" className="text-xs">
                                    {transaction.suggestedCategory || "other"}
                                  </Badge>
                                  {transaction.aiConfidence !== undefined &&
                                    transaction.aiConfidence !== null && (
                                      <span
                                        className={`text-[10px] font-medium ${
                                          transaction.aiConfidence >= 0.7
                                            ? "text-green-600 dark:text-green-400"
                                            : transaction.aiConfidence >= 0.4
                                              ? "text-yellow-600 dark:text-yellow-400"
                                              : "text-muted-foreground"
                                        }`}
                                        title={transaction.aiReason || undefined}
                                      >
                                        {Math.round(transaction.aiConfidence * 100)}%
                                      </span>
                                    )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </TabsContent>

                <TabsContent value="incomes" className="flex min-h-0 flex-1 flex-col space-y-3">
                  <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-[30px]">
                            <Checkbox
                              checked={
                                selectedNewIncomes.size === uploadState.results.newIncomes.length
                              }
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedNewIncomes(
                                    new Set(
                                      uploadState.results.newIncomes.map(
                                        (t) => `${t.date}-${t.description}`,
                                      ),
                                    ),
                                  );
                                } else {
                                  setSelectedNewIncomes(new Set());
                                }
                              }}
                            />
                          </TableHead>
                          <TableHead className="text-xs">Description</TableHead>
                          <TableHead className="text-xs">Amount</TableHead>
                          <TableHead className="text-xs">Category</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {uploadState.results.newIncomes.map((transaction) => {
                          const key = `${transaction.date}-${transaction.description}`;
                          return (
                            <TableRow key={key}>
                              <TableCell>
                                <Checkbox
                                  checked={selectedNewIncomes.has(key)}
                                  onCheckedChange={() => toggleNewIncomeSelection(key)}
                                />
                              </TableCell>
                              <TableCell className="py-2 text-xs font-medium">
                                <div className="flex items-center gap-2">
                                  <MerchantIcon
                                    name={transaction.merchant?.name || transaction.description}
                                    logoUrl={null}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <div
                                      className="max-w-[120px] truncate"
                                      title={transaction.description}
                                    >
                                      {transaction.description}
                                    </div>
                                    {transaction.merchant &&
                                      transaction.merchant.name !== transaction.description && (
                                        <div className="max-w-[120px] truncate text-[10px] text-muted-foreground">
                                          → {transaction.merchant.name}
                                        </div>
                                      )}
                                  </div>
                                </div>
                                <div className="mt-0.5 text-xs text-muted-foreground">
                                  {formatDate(transaction.date)}
                                </div>
                              </TableCell>
                              <TableCell className="py-2 text-xs text-green-600">
                                {formatCurrency(transaction.amount)}
                              </TableCell>
                              <TableCell className="py-2">
                                <div className="flex items-center gap-1.5">
                                  <Badge variant="outline" className="text-xs">
                                    {transaction.suggestedCategory || "other"}
                                  </Badge>
                                  {transaction.aiConfidence !== undefined &&
                                    transaction.aiConfidence !== null && (
                                      <span
                                        className={`text-[10px] font-medium ${
                                          transaction.aiConfidence >= 0.7
                                            ? "text-green-600 dark:text-green-400"
                                            : transaction.aiConfidence >= 0.4
                                              ? "text-yellow-600 dark:text-yellow-400"
                                              : "text-muted-foreground"
                                        }`}
                                        title={transaction.aiReason || undefined}
                                      >
                                        {Math.round(transaction.aiConfidence * 100)}%
                                      </span>
                                    )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </TabsContent>

                <TabsContent value="errors" className="flex min-h-0 flex-1 flex-col space-y-3">
                  {uploadState.results.errors.length === 0 ? (
                    <div className="rounded-lg border p-4 text-center text-sm text-muted-foreground">
                      No errors — all rows parsed successfully.
                    </div>
                  ) : (
                    <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="text-xs">Row</TableHead>
                            <TableHead className="text-xs">Error</TableHead>
                            <TableHead className="text-xs">Raw Data</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {uploadState.results.errors.map((error, idx) => (
                            <TableRow key={idx}>
                              <TableCell className="py-2 text-xs">{error.row}</TableCell>
                              <TableCell className="py-2 text-xs text-destructive">
                                <div className="flex items-center gap-1">
                                  <AlertCircle className="h-3 w-3 shrink-0" />
                                  {error.message}
                                </div>
                                {error.column && (
                                  <div className="mt-0.5 text-[10px] text-muted-foreground">
                                    Column: {error.column}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell
                                className="max-w-[200px] truncate py-2 text-xs text-muted-foreground"
                                title={error.rawData}
                              >
                                {error.rawData || "—"}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            )}

            {uploadState.type === "review" && (
              <Button
                onClick={handleAcceptMatches}
                disabled={totalSelected === 0}
                className="w-full"
              >
                <CheckCircle2 className="mr-2 h-4 w-4" />
                Import {totalSelected} Transactions
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
