import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAccounts } from "@/hooks/useAccounts";
import { useCategories } from "@/hooks/useCategories";
import type { ListLookups } from "@/hooks/useListLookups";
import { getCategoryLabel } from "@/lib/categories";
import type { BulkAction, TransactionType } from "@/shared/types";

export type ValueAction = Exclude<BulkAction, "delete">;

interface BulkValueDialogProps {
  action: ValueAction | null;
  count: number;
  /** The directions among the selected rows, so only fitting categories are offered. */
  types: TransactionType[];
  lookups: ListLookups;
  onOpenChange: (open: boolean) => void;
  onApply: (action: ValueAction, value: string | null) => Promise<void>;
}

const copy: Record<ValueAction, { title: string; label: string; button: string }> = {
  setCategory: { title: "Set category", label: "Category", button: "Set category" },
  setAccount: { title: "Move to account", label: "Account", button: "Move" },
  assignTrip: { title: "Assign to trip", label: "Trip", button: "Assign" },
};

/** Asks for the one value a bulk action needs: a category, an account or a trip. */
export function BulkValueDialog({
  action,
  count,
  types,
  lookups,
  onOpenChange,
  onApply,
}: BulkValueDialogProps) {
  const [value, setValue] = useState("");
  const [isApplying, setIsApplying] = useState(false);
  const { categories } = useCategories();
  const { accounts } = useAccounts();

  useEffect(() => setValue(""), [action]);

  if (!action) return null;
  const text = copy[action];
  const target = count === 1 ? "1 transaction" : `${count} transactions`;

  const apply = async () => {
    setIsApplying(true);
    try {
      await onApply(action, value || null);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <ResponsiveDialog
      open
      onOpenChange={onOpenChange}
      title={text.title}
      description={`Applies to ${target}.`}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={apply} disabled={!value || isApplying}>
            {isApplying && <Loader2 className="animate-spin" />}
            {text.button}
          </Button>
        </>
      }
    >
      <Field id="bulk-value" label={text.label}>
        <Select value={value} onValueChange={setValue}>
          <SelectTrigger id="bulk-value" className="w-full">
            <SelectValue placeholder={`Choose a ${text.label.toLowerCase()}`} />
          </SelectTrigger>
          <SelectContent>
            {action === "setCategory" &&
              types.map((type) => (
                <SelectGroup key={type}>
                  {types.length > 1 && (
                    <SelectLabel>{type === "expense" ? "Expenses" : "Income"}</SelectLabel>
                  )}
                  {categories
                    .filter((c) => c.type === type)
                    .map((c) => (
                      <SelectItem key={c.id} value={c.name}>
                        <span aria-hidden="true">{c.emoji}</span> {getCategoryLabel(c.name)}
                      </SelectItem>
                    ))}
                </SelectGroup>
              ))}
            {action === "setAccount" &&
              accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            {action === "assignTrip" &&
              lookups.trips.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.title}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </Field>
      {action === "assignTrip" && lookups.trips.length === 0 && (
        <p className="mt-2 text-sm text-muted-foreground">
          No trips yet. Create one under <a href="/dashboard/trips">Trips</a> first.
        </p>
      )}
    </ResponsiveDialog>
  );
}
