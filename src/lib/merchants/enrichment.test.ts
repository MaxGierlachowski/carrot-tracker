// Run: npx tsx src/lib/merchants/enrichment.test.ts

import { isValidMerchantCategory } from "./enrichment";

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
    toMatch(re: RegExp) { if (typeof actual !== "string" || !re.test(actual)) throw new Error(`expected "${actual}" to match ${re}`); },
  };
}

console.log("\nisValidMerchantCategory");
test("validates expense categories", () => {
  expect(isValidMerchantCategory("food")).toBe(true);
  expect(isValidMerchantCategory("transport")).toBe(true);
  expect(isValidMerchantCategory("bills")).toBe(true);
  expect(isValidMerchantCategory("shopping")).toBe(true);
  expect(isValidMerchantCategory("entertainment")).toBe(true);
  expect(isValidMerchantCategory("health")).toBe(true);
});
test("validates income categories", () => {
  expect(isValidMerchantCategory("salary")).toBe(true);
  expect(isValidMerchantCategory("freelance")).toBe(true);
  expect(isValidMerchantCategory("investment")).toBe(true);
  expect(isValidMerchantCategory("rental")).toBe(true);
  expect(isValidMerchantCategory("business")).toBe(true);
  expect(isValidMerchantCategory("gift")).toBe(true);
  expect(isValidMerchantCategory("refund")).toBe(true);
});
test("validates other", () => {
  expect(isValidMerchantCategory("other")).toBe(true);
});
test("rejects unknown categories", () => {
  expect(isValidMerchantCategory("crypto")).toBe(false);
  expect(isValidMerchantCategory("travel")).toBe(false);
  expect(isValidMerchantCategory("")).toBe(false);
});
test("is case-insensitive", () => {
  expect(isValidMerchantCategory("FOOD")).toBe(true);
  expect(isValidMerchantCategory("Salary")).toBe(true);
  expect(isValidMerchantCategory("TRANSPORT")).toBe(true);
});

// --- extractCategoryFromAIResponse ---
// Tests the JSON parsing and validation logic inside callAIMerchantCategorization
function extractCategoryFromAIResponse(content: string): string | null {
  try {
    const parsed = JSON.parse(content);
    const category = parsed?.category;
    if (typeof category === "string" && isValidMerchantCategory(category)) {
      return category.toLowerCase();
    }
  } catch { /* ignore */ }
  return null;
}

console.log("\nextractCategoryFromAIResponse");
test("parses valid response", () => {
  expect(extractCategoryFromAIResponse('{"category":"food","confidence":0.95,"reason":"grocery store"}')).toBe("food");
});
test("lowercases category", () => {
  expect(extractCategoryFromAIResponse('{"category":"FOOD","confidence":0.9}')).toBe("food");
});
test("returns null for invalid category", () => {
  expect(extractCategoryFromAIResponse('{"category":"crypto","confidence":0.9}')).toBe(null);
});
test("returns null for missing category", () => {
  expect(extractCategoryFromAIResponse('{"confidence":0.9}')).toBe(null);
});
test("returns null for malformed JSON", () => {
  expect(extractCategoryFromAIResponse("not json")).toBe(null);
});
test("returns null for empty object", () => {
  expect(extractCategoryFromAIResponse("{}")).toBe(null);
});
test("accepts all valid merchant categories", () => {
  const cats = ["food","transport","shopping","bills","entertainment","health","salary","freelance","investment","rental","business","gift","refund","other"];
  for (const c of cats) {
    expect(extractCategoryFromAIResponse(JSON.stringify({category: c}))).toBe(c);
  }
});

console.log(`\n${passed} passed, ${failed} failed (${passed + failed} total)`);
process.exit(failed ? 1 : 0);
