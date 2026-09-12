/**
 * Compatibility alias for /api/transactions with type=income.
 *
 * Expenses and incomes are one collection now; these paths remain so existing
 * links and bookmarks keep working, and are removed once nothing calls them.
 */
import type { APIRoute } from "astro";

import { GET as listTransactions, POST as createTransaction } from "../transactions/index";

export const GET: APIRoute = (ctx) => {
  ctx.url.searchParams.set("type", "income");
  return listTransactions(ctx);
};

export const POST: APIRoute = createTransaction;
