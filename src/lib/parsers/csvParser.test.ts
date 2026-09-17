import { describe, expect, test } from "vitest";

import { parseCSV } from "./csvParser";

function csvFile(content: string, name = "statement.csv"): File {
  return new File([content], name, { type: "text/csv" });
}

/**
 * These pin the contract `POST /api/statements/upload` branches on: when a file
 * yields no transactions but does carry a header row, the route answers
 * `requiresMapping` and hands `rawHeaders` / `sampleRows` to the manual mapping
 * screen. Before this the route dropped all three, so the screen was unreachable
 * and an unmappable CSV came back as "0 transactions" with one opaque error.
 */
describe("parseCSV", () => {
  // Short merchant names defeat the description heuristic (it wants an average
  // length above five), and no header matches a keyword, so nothing is detected.
  const unmappable = [
    "c1,c2,c3",
    "2026-03-01,Rewe,-10",
    "2026-03-02,Aldi,-20",
    "2026-03-03,Lidl,-30",
  ].join("\n");

  test("hands back headers and samples when the columns cannot be detected", async () => {
    const parsed = await parseCSV(csvFile(unmappable));

    expect(parsed.transactions).toHaveLength(0);
    expect(parsed.detectedMapping).toBeUndefined();
    expect(parsed.rawHeaders).toEqual(["c1", "c2", "c3"]);
    expect(parsed.sampleRows).toHaveLength(3);
    expect(parsed.sampleRows?.[0]).toMatchObject({ c1: "2026-03-01", c2: "Rewe", c3: "-10" });
    expect(parsed.errors[0]?.message).toMatch(/map columns manually/i);
  });

  test("satisfies the condition the upload route uses to require mapping", async () => {
    const parsed = await parseCSV(csvFile(unmappable));

    expect(parsed.transactions.length === 0 && (parsed.rawHeaders?.length ?? 0) > 0).toBe(true);
  });

  test("auto-detects a mapping from recognisable headers", async () => {
    const parsed = await parseCSV(
      csvFile(
        [
          "Date,Description,Amount",
          "2026-01-15,Netflix Subscription,-12.99",
          "2026-01-16,Gehalt Max,3479.71",
        ].join("\n"),
      ),
    );

    expect(parsed.detectedMapping).toMatchObject({
      dateColumn: "Date",
      descriptionColumn: "Description",
      amountColumn: "Amount",
    });
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.transactions).toEqual([
      expect.objectContaining({
        date: "2026-01-15",
        description: "Netflix Subscription",
        amount: -12.99,
      }),
      expect.objectContaining({ date: "2026-01-16", description: "Gehalt Max", amount: 3479.71 }),
    ]);
    // The route echoes these back on the success path too, so the review screen
    // can re-open mapping without a second upload.
    expect(parsed.rawHeaders).toEqual(["Date", "Description", "Amount"]);
    expect(parsed.sampleRows).toHaveLength(2);
  });

  test("parses the same file once the mapping is supplied by hand", async () => {
    const mapping = { dateColumn: "c1", descriptionColumn: "c2", amountColumn: "c3" };
    const parsed = await parseCSV(csvFile(unmappable), { columnMapping: mapping });

    expect(parsed.errors).toHaveLength(0);
    expect(parsed.detectedMapping).toEqual(mapping);
    expect(parsed.transactions.map((t) => [t.date, t.description, t.amount])).toEqual([
      ["2026-03-01", "Rewe", -10],
      ["2026-03-02", "Aldi", -20],
      ["2026-03-03", "Lidl", -30],
    ]);
  });

  test("reports a bad hand-made mapping as row errors, not as silent success", async () => {
    const parsed = await parseCSV(csvFile(unmappable), {
      // Date and amount columns swapped -- the mistake the mapping screen exists
      // to let the user correct on a second pass.
      columnMapping: { dateColumn: "c3", descriptionColumn: "c2", amountColumn: "c1" },
    });

    expect(parsed.transactions).toHaveLength(0);
    expect(parsed.errors).toHaveLength(3);
    expect(parsed.errors[0]?.message).toMatch(/invalid date format/i);
    // Still enough to re-open the mapping screen rather than show an empty review.
    expect(parsed.rawHeaders).toEqual(["c1", "c2", "c3"]);
  });

  test("handles separate debit and credit columns", async () => {
    const parsed = await parseCSV(
      csvFile(
        [
          "Posting Date,Payee,Debit,Credit",
          "15/01/2026,Supermarket,24.50,",
          "16/01/2026,Refund,,10.00",
        ].join("\n"),
      ),
    );

    expect(parsed.detectedMapping).toMatchObject({
      dateColumn: "Posting Date",
      descriptionColumn: "Payee",
      debitColumn: "Debit",
      creditColumn: "Credit",
    });
    expect(parsed.transactions.map((t) => t.amount)).toEqual([-24.5, 10]);
  });
});
