// Run: npx tsx src/lib/ai/categorize.test.ts

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  PASS: ${name}`);
  } catch (e) {
    failed++;
    console.log(`  FAIL: ${name} — ${(e as Error).message}`);
  }
}

function expect(actual: unknown) {
  return {
    toBe(expected: unknown) { if (actual !== expected) throw new Error(`expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); },
    toHaveLength(len: number) { if (Array.isArray(actual) && actual.length !== len) throw new Error(`expected length ${len}, got ${actual.length}`); },
  };
}

// --- validateConfidence ---
function validateConfidence(raw: unknown): number {
  if (typeof raw !== "number" || !isFinite(raw)) return 0.5;
  return Math.min(1, Math.max(0, raw));
}

console.log("\nvalidateConfidence");
test("clamps to 0-1", () => {
  expect(validateConfidence(0.5)).toBe(0.5);
  expect(validateConfidence(1.5)).toBe(1);
  expect(validateConfidence(-0.5)).toBe(0);
  expect(validateConfidence(0)).toBe(0);
  expect(validateConfidence(1)).toBe(1);
});
test("defaults non-numbers to 0.5", () => {
  expect(validateConfidence("high")).toBe(0.5);
  expect(validateConfidence(null)).toBe(0.5);
  expect(validateConfidence(undefined)).toBe(0.5);
  expect(validateConfidence(NaN)).toBe(0.5);
  expect(validateConfidence(Infinity)).toBe(0.5);
});

// --- isValidCategory ---
function isValidCategory(category: string, type: "expense" | "income"): boolean {
  const expenseCats = new Set(["food", "transport", "shopping", "bills", "entertainment", "health", "other"]);
  const incomeCats = new Set(["salary", "freelance", "investment", "rental", "business", "gift", "refund", "other"]);
  return (type === "expense" ? expenseCats : incomeCats).has(category.toLowerCase());
}

console.log("\nisValidCategory");
test("validates expense categories", () => {
  expect(isValidCategory("food", "expense")).toBe(true);
  expect(isValidCategory("transport", "expense")).toBe(true);
  expect(isValidCategory("bills", "expense")).toBe(true);
});
test("validates income categories", () => {
  expect(isValidCategory("salary", "income")).toBe(true);
  expect(isValidCategory("freelance", "income")).toBe(true);
});
test("rejects cross-type categories", () => {
  expect(isValidCategory("salary", "expense")).toBe(false);
  expect(isValidCategory("food", "income")).toBe(false);
});
test("rejects unknown categories", () => {
  expect(isValidCategory("crypto", "expense")).toBe(false);
});
test("is case-insensitive", () => {
  expect(isValidCategory("FOOD", "expense")).toBe(true);
  expect(isValidCategory("Salary", "income")).toBe(true);
});

// --- parseCategorizationEntry ---
interface ParsedCategorizationEntry {
  id: number; category: string; confidence: number; reason: string; merchantSuggestion: string | null;
}
function parseCategorizationEntry(raw: unknown): ParsedCategorizationEntry | null {
  if (typeof raw !== "object" || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== "number" || obj.id < 1) return null;
  if (typeof obj.category !== "string" || obj.category.length === 0) return null;
  if (obj.confidence !== undefined && (typeof obj.confidence !== "number" || !isFinite(obj.confidence))) return null;
  if (obj.reason !== undefined && typeof obj.reason !== "string") return null;
  if (obj.merchantSuggestion !== undefined && typeof obj.merchantSuggestion !== "string") return null;
  return {
    id: obj.id, category: obj.category.toLowerCase(),
    confidence: typeof obj.confidence === "number" ? obj.confidence : 0,
    reason: typeof obj.reason === "string" ? obj.reason : "",
    merchantSuggestion: typeof obj.merchantSuggestion === "string" ? obj.merchantSuggestion : null,
  };
}

console.log("\nparseCategorizationEntry");
test("parses valid entry", () => {
  const r = parseCategorizationEntry({ id: 1, category: "food", confidence: 0.9, reason: "test", merchantSuggestion: "Walmart" });
  expect(r?.id).toBe(1);
  expect(r?.category).toBe("food");
  expect(r?.confidence).toBe(0.9);
});
test("rejects invalid id", () => {
  expect(parseCategorizationEntry({ id: "abc", category: "food" })).toBe(null);
  expect(parseCategorizationEntry({ id: 0, category: "food" })).toBe(null);
});
test("rejects missing category", () => {
  expect(parseCategorizationEntry({ id: 1, confidence: 0.9 })).toBe(null);
  expect(parseCategorizationEntry({ id: 1, category: "" })).toBe(null);
});
test("rejects invalid confidence", () => {
  expect(parseCategorizationEntry({ id: 1, category: "food", confidence: "high" })).toBe(null);
});
test("rejects invalid reason type", () => {
  expect(parseCategorizationEntry({ id: 1, category: "food", reason: 123 })).toBe(null);
});
test("accepts missing optional fields", () => {
  const r = parseCategorizationEntry({ id: 1, category: "food" });
  expect(r?.confidence).toBe(0);
  expect(r?.reason).toBe("");
  expect(r?.merchantSuggestion).toBe(null);
});

// --- parseCategorizationResponse ---
type CategorizationInput = { id: number; transactionType: "expense" | "income"; description: string; amount: number; date: string };
type CategorizationOutput = { id: number; transactionType: "expense" | "income"; category: string; confidence: number; reason: string; merchantSuggestion: string | null; source: "ai" };

function parseCategorizationResponse(content: string, transactions: CategorizationInput[]): CategorizationOutput[] {
  const results: CategorizationOutput[] = [];
  const validIds = new Set(transactions.map(t => t.id));
  const txMap = new Map(transactions.map(t => [t.id, t]));
  let parsed: unknown;
  try { parsed = JSON.parse(content); } catch { return results; }
  const entries: unknown[] =
    typeof parsed === "object" && parsed !== null && Array.isArray((parsed as Record<string, unknown>).results)
      ? (parsed as Record<string, unknown>).results as unknown[]
      : Array.isArray(parsed) ? parsed : [];
  for (const raw of entries) {
    const entry = parseCategorizationEntry(raw);
    if (!entry || !validIds.has(entry.id)) continue;
    const tx = txMap.get(entry.id);
    results.push({
      id: entry.id, transactionType: tx?.transactionType || "expense",
      category: entry.category, confidence: validateConfidence(entry.confidence),
      reason: entry.reason, merchantSuggestion: entry.merchantSuggestion, source: "ai",
    });
  }
  return results;
}

const txs: CategorizationInput[] = [
  { id: 1, transactionType: "expense", description: "UBER", amount: 24.5, date: "2025-01-01" },
  { id: 2, transactionType: "expense", description: "AMAZON", amount: 49.99, date: "2025-01-01" },
  { id: 3, transactionType: "income", description: "SALARY", amount: 5000, date: "2025-01-01" },
];

console.log("\nparseCategorizationResponse");
test("parses JSON object with results wrapper", () => {
  const content = JSON.stringify({
    results: [
      { id: 1, category: "transport", confidence: 0.9, reason: "Uber", merchantSuggestion: "Uber" },
      { id: 2, category: "shopping", confidence: 0.85, reason: "Amazon", merchantSuggestion: "Amazon" },
    ],
  });
  const result = parseCategorizationResponse(content, txs);
  expect(result.length).toBe(2);
  expect(result[0].category).toBe("transport");
  expect(result[1].category).toBe("shopping");
});
test("parses JSON array fallback", () => {
  const content = JSON.stringify([
    { id: 1, category: "transport", confidence: 0.9, reason: "Uber" },
    { id: 2, category: "shopping", confidence: 0.85, reason: "Amazon" },
  ]);
  expect(parseCategorizationResponse(content, txs).length).toBe(2);
});
test("skips unknown ids", () => {
  const content = JSON.stringify({
    results: [
      { id: 1, category: "transport", confidence: 0.9, reason: "ok" },
      { id: 999, category: "food", confidence: 0.5, reason: "bad" },
    ],
  });
  const r = parseCategorizationResponse(content, txs);
  expect(r.length).toBe(1);
  expect(r[0].id).toBe(1);
});
test("returns empty for malformed JSON", () => {
  expect(parseCategorizationResponse("not json", txs).length).toBe(0);
});
test("returns empty for empty object", () => {
  expect(parseCategorizationResponse("{}", txs).length).toBe(0);
});
test("returns empty for object without results key", () => {
  expect(parseCategorizationResponse('{"other":"value"}', txs).length).toBe(0);
});
test("lowercases categories", () => {
  const content = JSON.stringify({ results: [{ id: 1, category: "TRANSPORT", confidence: 0.9, reason: "t" }] });
  expect(parseCategorizationResponse(content, txs)[0].category).toBe("transport");
});
test("assigns transaction type from input", () => {
  const content = JSON.stringify({ results: [{ id: 3, category: "salary", confidence: 0.99, reason: "p" }] });
  expect(parseCategorizationResponse(content, txs)[0].transactionType).toBe("income");
});
test("defaults missing confidence to 0", () => {
  const content = JSON.stringify({ results: [{ id: 1, category: "transport", reason: "nc" }] });
  expect(parseCategorizationResponse(content, txs)[0].confidence).toBe(0);
});

// --- recordUserCorrection guard logic ---
// Tests the pure logic: correction should no-op when no categorization_log entry exists,
// and should only proceed when the entry does exist.
interface MockLogEntry { id: number; tracker_id: number; transaction_type: string; transaction_id: number; user_corrected_category: string | null; }
type CorrectionResult = "no-entry" | "updated" | "error";

function simulateCorrection(
  logs: MockLogEntry[],
  trackerId: number,
  transactionType: "expense" | "income",
  transactionId: number,
  correctedCategory: string,
): CorrectionResult {
  const existing = logs.find(
    (l) => l.tracker_id === trackerId && l.transaction_type === transactionType && l.transaction_id === transactionId,
  );
  if (!existing) return "no-entry";
  if (correctedCategory.length === 0) return "error";
  existing.user_corrected_category = correctedCategory;
  return "updated";
}

console.log("\nrecordUserCorrection guard logic");
test("no-ops when no categorization_log entry exists", () => {
  const logs: MockLogEntry[] = [];
  expect(simulateCorrection(logs, 1, "expense", 42, "food")).toBe("no-entry");
});
test("updates when categorization_log entry exists", () => {
  const logs: MockLogEntry[] = [{ id: 1, tracker_id: 1, transaction_type: "expense", transaction_id: 42, user_corrected_category: null }];
  const result = simulateCorrection(logs, 1, "expense", 42, "food");
  expect(result).toBe("updated");
  expect(logs[0].user_corrected_category).toBe("food");
});
test("no-ops for different tracker_id (scoping)", () => {
  const logs: MockLogEntry[] = [{ id: 1, tracker_id: 1, transaction_type: "expense", transaction_id: 42, user_corrected_category: null }];
  expect(simulateCorrection(logs, 2, "expense", 42, "food")).toBe("no-entry");
});
test("no-ops for different transaction_type (scoping)", () => {
  const logs: MockLogEntry[] = [{ id: 1, tracker_id: 1, transaction_type: "expense", transaction_id: 42, user_corrected_category: null }];
  expect(simulateCorrection(logs, 1, "income", 42, "food")).toBe("no-entry");
});
test("no-ops for different transaction_id (scoping)", () => {
  const logs: MockLogEntry[] = [{ id: 1, tracker_id: 1, transaction_type: "expense", transaction_id: 42, user_corrected_category: null }];
  expect(simulateCorrection(logs, 1, "expense", 99, "food")).toBe("no-entry");
});
test("overwrites previous correction", () => {
  const logs: MockLogEntry[] = [{ id: 1, tracker_id: 1, transaction_type: "expense", transaction_id: 42, user_corrected_category: "food" }];
  expect(simulateCorrection(logs, 1, "expense", 42, "transport")).toBe("updated");
  expect(logs[0].user_corrected_category).toBe("transport");
});

// --- Feedback endpoint input validation ---
const VALID_FEEDBACK_TYPES = new Set(["expense", "income"]);

function validateFeedbackBody(body: Record<string, unknown>): string | null {
  const { transaction_type, transaction_id, corrected_category } = body;
  if (typeof transaction_type !== "string" || !VALID_FEEDBACK_TYPES.has(transaction_type)) {
    return "transaction_type must be 'expense' or 'income'";
  }
  const txId = Number(transaction_id);
  if (!Number.isFinite(txId) || txId < 1) {
    return "Valid transaction_id is required";
  }
  if (typeof corrected_category !== "string" || corrected_category.trim() === "") {
    return "corrected_category is required";
  }
  return null;
}

console.log("\nFeedback endpoint input validation");
test("accepts valid expense feedback body", () => {
  expect(validateFeedbackBody({ transaction_type: "expense", transaction_id: 1, corrected_category: "food" })).toBe(null);
});
test("accepts valid income feedback body", () => {
  expect(validateFeedbackBody({ transaction_type: "income", transaction_id: 42, corrected_category: "salary" })).toBe(null);
});
test("rejects invalid transaction_type", () => {
  expect(validateFeedbackBody({ transaction_type: "transfer", transaction_id: 1, corrected_category: "food" })).toBe("transaction_type must be 'expense' or 'income'");
});
test("rejects missing transaction_type", () => {
  expect(validateFeedbackBody({ transaction_id: 1, corrected_category: "food" })?.includes("transaction_type")).toBe(true);
});
test("rejects non-numeric transaction_id", () => {
  expect(validateFeedbackBody({ transaction_type: "expense", transaction_id: "abc", corrected_category: "food" })).toBe("Valid transaction_id is required");
});
test("rejects negative transaction_id", () => {
  expect(validateFeedbackBody({ transaction_type: "expense", transaction_id: -1, corrected_category: "food" })).toBe("Valid transaction_id is required");
});
test("rejects zero transaction_id", () => {
  expect(validateFeedbackBody({ transaction_type: "expense", transaction_id: 0, corrected_category: "food" })).toBe("Valid transaction_id is required");
});
test("rejects missing corrected_category", () => {
  expect(validateFeedbackBody({ transaction_type: "expense", transaction_id: 1 })).toBe("corrected_category is required");
});
test("rejects empty corrected_category", () => {
  expect(validateFeedbackBody({ transaction_type: "expense", transaction_id: 1, corrected_category: "" })).toBe("corrected_category is required");
});
test("rejects whitespace-only corrected_category", () => {
  expect(validateFeedbackBody({ transaction_type: "expense", transaction_id: 1, corrected_category: "   " })).toBe("corrected_category is required");
});
test("allows fractional transaction_id (DB will not match)", () => {
  expect(validateFeedbackBody({ transaction_type: "expense", transaction_id: 1.5, corrected_category: "food" })).toBe(null);
});
test("accepts string transaction_id that parses to integer", () => {
  expect(validateFeedbackBody({ transaction_type: "expense", transaction_id: "42", corrected_category: "food" })).toBe(null);
});

console.log(`\n${passed} passed, ${failed} failed (${passed + failed} total)`);
process.exit(failed ? 1 : 0);
