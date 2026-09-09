export type EditMode = "single" | "all" | "future";

export interface EditExpenseRequest {
  description: string;
  amount: number;
  category: string;
  expense_date: string;
  is_recurring: boolean;
  // Recurring fields (if converting or editing series)
  frequency?: string;
  start_date?: string;
  end_date?: string | null;
  // Flags
  convert_to_recurring?: boolean;
}

export interface EditIncomeRequest {
  description: string;
  amount: number;
  category: string;
  income_date: string;
  is_recurring: boolean;
  // Recurring fields
  frequency?: string;
  start_date?: string;
  end_date?: string | null;
  // Flags
  convert_to_recurring?: boolean;
}
