import type { Tables } from "./database.types";

export type Merchant = Tables<"merchants">;

export interface ExpenseWithMerchant extends Tables<"expenses"> {
	merchant: Merchant | null;
}

export interface IncomeWithMerchant extends Tables<"incomes"> {
	merchant: Merchant | null;
}
