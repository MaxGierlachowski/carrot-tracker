import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Tables } from "@/lib/database.types";
import type { EditMode } from "@/lib/edit-types";

import ExpenseForm from "./ExpenseForm";
import IncomeForm from "./IncomeForm";

type Expense = Tables<"expenses">;
type Income = Tables<"incomes">;

interface EditEntryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: Expense | Income | null;
  type: "expense" | "income";
  editMode: EditMode;
  onSuccess: () => void;
}

export default function EditEntryModal({
  open,
  onOpenChange,
  entry,
  type,
  editMode,
  onSuccess,
}: EditEntryModalProps) {
  if (!open || !entry) return null;

  const handleSuccess = () => {
    onSuccess();
    onOpenChange(false);
  };

  const handleCancel = () => {
    onOpenChange(false);
  };

  return (
    <div className="fixed inset-0 z-50">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={handleCancel} />

      {/* Full-screen container */}
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="bg-background relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg shadow-2xl">
          {/* Close button */}
          <Button
            variant="ghost"
            size="icon"
            className="hover:bg-muted absolute top-4 right-4 z-10 h-10 w-10 rounded-full"
            onClick={handleCancel}
            aria-label="Close"
          >
            <X className="h-6 w-6" />
          </Button>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {type === "expense" ? (
              <ExpenseForm
                mode="edit"
                expense={entry as Expense}
                editMode={editMode}
                onCancel={handleCancel}
                onSuccess={handleSuccess}
              />
            ) : (
              <IncomeForm
                mode="edit"
                income={entry as Income}
                editMode={editMode}
                onCancel={handleCancel}
                onSuccess={handleSuccess}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
