import { GraduationCap, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useApi } from "@/hooks/useApi";
import { useCategories } from "@/hooks/useCategories";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage } from "@/lib/api-client";
import { getCategoryEmoji } from "@/lib/category-types";
import { formatDate } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { CategoryRule } from "@/shared/types";

/** Merchant -> category rules learned from the user's corrections, each removable. */
export function LearnedRulesCard() {
  const { data, error, isLoading, refetch, setData } = useApi<CategoryRule[]>("/api/ai/rules");
  const { categories } = useCategories();
  const { confirm, dialogProps } = useConfirm();
  const rules = data ?? [];

  const emojiOf = (rule: CategoryRule) =>
    categories.find((c) => c.name === rule.category && c.type === rule.type)?.emoji ??
    getCategoryEmoji(rule.category);

  const remove = async (rule: CategoryRule) => {
    const ok = await confirm({
      title: t("Forget the rule for {merchantKey}?", { merchantKey: rule.merchantKey }),
      description: t("Bookings it already categorized keep their category."),
      confirmLabel: t("Forget rule"),
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/ai/rules/${rule.id}`);
      setData((prev) => (prev ?? []).filter((r) => r.id !== rule.id));
      toast.success(t("Rule forgotten"));
    } catch (err) {
      toast.error(errorMessage(err, t("The rule could not be removed.")));
    }
  };

  return (
    <SectionCard
      flush
      title={t("Learned rules")}
      description={t("When you change a category, the merchant gets that category from then on.")}
      contentClassName="[&>ul>li:first-child]:border-t-0"
    >
      {isLoading ? (
        <LoadingSkeleton count={2} label={t("Loading rules")} />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} className="m-4" />
      ) : rules.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          iconKind="ai"
          title={t("No rules yet")}
          description={t("Correct a category on a booking and a rule appears here.")}
        />
      ) : (
        <ul>
          {rules.map((rule) => (
            <li
              key={rule.id}
              className="flex min-h-[60px] items-center gap-3 border-t px-5 py-2 text-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{rule.merchantKey}</p>
                <p className="text-xs text-muted-foreground">
                  {t("Learned {date}", { date: formatDate(rule.updated) })}
                </p>
              </div>
              <Badge variant="neutral" className="max-w-[45%]">
                <span aria-hidden="true">{emojiOf(rule)}</span>
                <span className="truncate">{rule.category}</span>
              </Badge>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => remove(rule)}
                aria-label={t("Forget the rule for {merchantKey}", {
                  merchantKey: rule.merchantKey,
                })}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog {...dialogProps} />
    </SectionCard>
  );
}
