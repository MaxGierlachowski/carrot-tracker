import type { Tables } from "./database.types";
import type { ExpenseCategory, IncomeCategory } from "./ai/prompts";

export type Merchant = Tables<"merchants">;

export type MerchantCategory = ExpenseCategory | IncomeCategory;

export interface ExpenseWithMerchant extends Tables<"expenses"> {
	merchant: Merchant | null;
}

export interface IncomeWithMerchant extends Tables<"incomes"> {
	merchant: Merchant | null;
}
