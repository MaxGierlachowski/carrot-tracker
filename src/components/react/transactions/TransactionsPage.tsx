import { Loader2, Sparkles, Upload } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { FilterBar } from "@/components/react/shared/FilterBar";
import { PageHeader } from "@/components/react/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { useFilters } from "@/hooks/useFilters";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { useSummary } from "@/hooks/useSummary";
import { type SortField, useTransactions } from "@/hooks/useTransactions";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { formatSignedCurrency } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { CategorizeResponse } from "@/shared/types";

import { allCategories, byAi, ListToolbar, needsReview, type SortValue } from "./ListToolbar";
import { Pagination } from "./Pagination";
import { ReviewBanner } from "./ReviewBanner";
import { TransactionList } from "./TransactionList";
import { type TypeFilter, TypeTabs } from "./TypeTabs";

interface TransactionsPageProps {
  initialStartDate?: string;
  initialEndDate?: string;
  initialAccountId?: string | null;
  /** `?review=1`: open on the rows that need a category check. */
  initialReview?: boolean;
}

/** /dashboard/transactions: search, filters, the full list and bulk actions. */
export default function TransactionsPage({
  initialStartDate,
  initialEndDate,
  initialAccountId,
  initialReview = false,
}: TransactionsPageProps) {
  const isDesktop = useIsDesktop();
  const filters = useFilters({
    startDate: initialStartDate,
    endDate: initialEndDate,
    accountId: initialAccountId ?? null,
  });
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(initialReview ? needsReview : allCategories);
  const [sort, setSort] = useState<SortValue>("date:desc");
  const [type, setType] = useState<TypeFilter>("all");
  const [isCategorizing, setIsCategorizing] = useState(false);

  const [sortBy, sortOrder] = sort.split(":") as [SortField, "asc" | "desc"];
  const list = useTransactions({
    startDate: filters.startDate,
    endDate: filters.endDate,
    accountId: filters.accountId,
    type: type === "all" ? undefined : type,
    search: search || undefined,
    category: category.startsWith("__") ? undefined : category,
    categoryStatus: category === needsReview ? "review" : undefined,
    aiCategorized: category === byAi,
    sortBy,
    sortOrder,
  });
  const { summary } = useSummary(filters);

  const recategorize = async () => {
    const transactionIds = list.transactions
      .filter((tx) => tx.type !== "transfer")
      .map((tx) => tx.id);
    if (!transactionIds.length) return;
    setIsCategorizing(true);
    try {
      const { results, aiStatus } = await api.post<CategorizeResponse>("/api/ai/categorize", {
        transactionIds,
      });
      const byModel = results.filter((r) => r.source === "ai").length;
      if (aiStatus === "failed") {
        toast.warning(t("AI unavailable"), {
          description: t("{count} categorized without it and marked for review.", {
            count: results.length,
          }),
        });
      } else {
        toast.success(t("Categorized {count} on this page", { count: results.length }), {
          description: t("{byModel} by AI, {count} from rules, history or keywords.", {
            byModel,
            count: results.length - byModel,
          }),
        });
      }
      emit("transactions-changed");
    } catch (err) {
      toast.error(errorMessage(err, t("Re-categorization failed")));
    } finally {
      setIsCategorizing(false);
    }
  };

  const description = summary
    ? t("{count} bookings · {spent} spent, {income} income", {
        count: summary.transactionCount,
        spent: formatSignedCurrency(summary.totalExpenses, "expense"),
        income: formatSignedCurrency(summary.totalIncome, "income"),
      })
    : t("Every booking in the selected period.");

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={t("Transactions")}
        description={description}
        actions={
          <>
            {list.aiEnabled && (
              <Button variant="outline" onClick={recategorize} disabled={isCategorizing}>
                {isCategorizing ? <Loader2 className="animate-spin" /> : <Sparkles />}
                {t("Re-categorize with AI")}
              </Button>
            )}
            <Button variant="outline" asChild className="max-lg:hidden">
              <a href="/dashboard/upload-statement">
                <Upload />
                {t("Import CSV")}
              </a>
            </Button>
          </>
        }
      />
      <ReviewBanner stacked={!isDesktop} />
      <ListToolbar
        search={search}
        onSearch={setSearch}
        category={category}
        onCategory={setCategory}
        sort={sort}
        onSort={setSort}
        aiEnabled={list.aiEnabled}
      >
        <FilterBar
          initialStartDate={initialStartDate}
          initialEndDate={initialEndDate}
          initialAccountId={initialAccountId}
          className="max-sm:w-full"
        />
      </ListToolbar>
      <TypeTabs value={type} onChange={setType} withTransfers className="max-lg:w-full" />
      <TransactionList list={list} footer={<Pagination list={list} />} />
      <div className="lg:hidden">
        <Pagination list={list} />
      </div>
    </div>
  );
}
