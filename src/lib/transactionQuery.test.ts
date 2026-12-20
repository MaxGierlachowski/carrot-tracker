import { describe, expect, it } from "vitest";

import { currentPage, listParams, pageCount } from "./transactionQuery";

describe("listParams", () => {
  it("leaves out all accounts and an unset AI filter", () => {
    expect(listParams({ accountId: null, aiCategorized: false }, 1, 20)).toEqual({
      accountId: undefined,
      aiCategorized: undefined,
      page: 1,
      perPage: 20,
    });
  });

  it("passes the filters through with the page", () => {
    expect(
      listParams(
        {
          startDate: "2026-12-01",
          endDate: "2026-12-31",
          accountId: "aaaaaaaaaaaaaaa",
          type: "transfer",
          search: "rewe",
          categoryStatus: "review",
          aiCategorized: true,
          sortBy: "amount",
          sortOrder: "asc",
        },
        3,
        50,
      ),
    ).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      accountId: "aaaaaaaaaaaaaaa",
      type: "transfer",
      search: "rewe",
      categoryStatus: "review",
      aiCategorized: "true",
      sortBy: "amount",
      sortOrder: "asc",
      page: 3,
      perPage: 50,
    });
  });
});

describe("currentPage", () => {
  const key = JSON.stringify({ search: "rewe" });

  it("keeps the page picked for the same query", () => {
    expect(currentPage({ key, page: 4 }, key)).toBe(4);
  });

  it("returns to page one when the query changes", () => {
    expect(currentPage({ key, page: 4 }, JSON.stringify({ search: "lidl" }))).toBe(1);
  });
});

describe("pageCount", () => {
  it("rounds up partial pages", () => {
    expect(pageCount(41, 20)).toBe(3);
    expect(pageCount(40, 20)).toBe(2);
  });

  it("is at least one for an empty list", () => {
    expect(pageCount(0, 20)).toBe(1);
  });
});
