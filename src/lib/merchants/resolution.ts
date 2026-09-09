import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, TablesInsert } from "@/lib/database.types";

import { enrichMerchantCategory } from "./enrichment";

/**
 * Merchant resolution service - maps messy bank statement descriptions
 * to clean merchant names using pattern matching and fuzzy matching.
 */

// Pattern definitions for common bank statement formats
interface MerchantPattern {
  pattern: RegExp;
  extract: (match: RegExpMatchArray) => { name: string; domain?: string } | null;
}

// Common merchant patterns from bank statements
const MERCHANT_PATTERNS: MerchantPattern[] = [
  // Amazon variants: AMZN*1234ABCD, AMZN Mktp, Amazon.com
  {
    pattern: /^(?:AMZN|Amazon)[\s*]*(.*)$/i,
    extract: (_match) => ({
      name: "Amazon",
      domain: "amazon.com",
    }),
  },
  // Square payments: SQ *COFFEE SHOP, SQ*MERCHANT
  {
    pattern: /^SQ\s*[*\s]+(.+)$/i,
    extract: (match) => ({
      name: cleanMerchantName(match[1]),
    }),
  },
  // Toast POS: TST* RESTAURANT, Toast*Merchant
  {
    pattern: /^(?:TST|Toast)[*\s]*(.+)$/i,
    extract: (match) => ({
      name: cleanMerchantName(match[1]),
    }),
  },
  // Clover POS: CLV*MERCHANT
  {
    pattern: /^CLV[*\s]*(.+)$/i,
    extract: (match) => ({
      name: cleanMerchantName(match[1]),
    }),
  },
  // Stripe: STR*MERCHANT, Stripe
  {
    pattern: /^(?:STR|Stripe)[*\s]*(.+)$/i,
    extract: (match) => ({
      name: cleanMerchantName(match[1]),
    }),
  },
  // PayPal: PAYPAL *MERCHANT
  {
    pattern: /^PAYPAL\s*[*\s]*(.+)$/i,
    extract: (match) => ({
      name: cleanMerchantName(match[1]),
    }),
  },
  // DoorDash: DOORDASH*MERCHANT
  {
    pattern: /^DOORDASH[*\s]*(.+)$/i,
    extract: (match) => ({
      name: `DoorDash - ${cleanMerchantName(match[1])}`,
      domain: "doordash.com",
    }),
  },
  // Uber Eats: UBER EATS, EATS*
  {
    pattern: /^(?:UBER\s*EATS|EATS[*\s]*.+)$/i,
    extract: (_match) => ({
      name: "Uber Eats",
      domain: "ubereats.com",
    }),
  },
  // Uber: UBER*TRIP, UBER *TRIP
  {
    pattern: /^UBER[*\s]*(?!EATS)(.+)$/i,
    extract: (_match) => ({
      name: "Uber",
      domain: "uber.com",
    }),
  },
  // Lyft: LYFT*RIDE
  {
    pattern: /^LYFT[*\s]*(.+)$/i,
    extract: (_match) => ({
      name: "Lyft",
      domain: "lyft.com",
    }),
  },
  // Grubhub: GRUBHUB*MERCHANT, GRUBHUB
  {
    pattern: /^GRUBHUB[*\s]*(.+)?$/i,
    extract: (match) => ({
      name: match[1] ? `Grubhub - ${cleanMerchantName(match[1])}` : "Grubhub",
      domain: "grubhub.com",
    }),
  },
  // Spotify: SPOTIFY, SPOTIFY*SUBSCRIPTION
  {
    pattern: /^SPOTIFY/i,
    extract: (_match) => ({
      name: "Spotify",
      domain: "spotify.com",
    }),
  },
  // Netflix: NETFLIX.COM, NETFLIX
  {
    pattern: /^NETFLIX/i,
    extract: (_match) => ({
      name: "Netflix",
      domain: "netflix.com",
    }),
  },
  // Apple: APPLE.COM*BILL, APPLE
  {
    pattern: /^APPLE(?:\.COM)?/i,
    extract: (_match) => ({
      name: "Apple",
      domain: "apple.com",
    }),
  },
  // Google: GOOGLE *SERVICES, GOOGLE
  {
    pattern: /^GOOGLE[*\s]*(.+)?$/i,
    extract: (match) => ({
      name: match[1] ? `Google ${cleanMerchantName(match[1])}` : "Google",
      domain: "google.com",
    }),
  },
  // Shopify: SHOPIFY*STORE
  {
    pattern: /^SHOPIFY[*\s]*(.+)$/i,
    extract: (match) => ({
      name: cleanMerchantName(match[1]),
    }),
  },
];

// Known merchant mappings (hardcoded common merchants)
const KNOWN_MERCHANTS: Record<string, { name: string; domain?: string }> = {
  starbucks: { name: "Starbucks", domain: "starbucks.com" },
  mcdonalds: { name: "McDonald's", domain: "mcdonalds.com" },
  "mcdonald's": { name: "McDonald's", domain: "mcdonalds.com" },
  chipotle: { name: "Chipotle", domain: "chipotle.com" },
  target: { name: "Target", domain: "target.com" },
  walmart: { name: "Walmart", domain: "walmart.com" },
  costco: { name: "Costco", domain: "costco.com" },
  bestbuy: { name: "Best Buy", domain: "bestbuy.com" },
  "best buy": { name: "Best Buy", domain: "bestbuy.com" },
  nike: { name: "Nike", domain: "nike.com" },
  adidas: { name: "Adidas", domain: "adidas.com" },
  zara: { name: "Zara", domain: "zara.com" },
  hm: { name: "H&M", domain: "hm.com" },
  "h&m": { name: "H&M", domain: "hm.com" },
  shell: { name: "Shell", domain: "shell.com" },
  bp: { name: "BP", domain: "bp.com" },
  exxon: { name: "Exxon", domain: "exxon.com" },
  chevron: { name: "Chevron", domain: "chevron.com" },
  safeway: { name: "Safeway", domain: "safeway.com" },
  wholefoods: { name: "Whole Foods", domain: "wholefoodsmarket.com" },
  "whole foods": { name: "Whole Foods", domain: "wholefoodsmarket.com" },
  traderjoes: { name: "Trader Joe's", domain: "traderjoes.com" },
  "trader joe's": { name: "Trader Joe's", domain: "traderjoes.com" },
  cvs: { name: "CVS Pharmacy", domain: "cvs.com" },
  walgreens: { name: "Walgreens", domain: "walgreens.com" },
  "7-eleven": { name: "7-Eleven", domain: "7-eleven.com" },
  "7eleven": { name: "7-Eleven", domain: "7-eleven.com" },
  subway: { name: "Subway", domain: "subway.com" },
  dominos: { name: "Domino's", domain: "dominos.com" },
  "domino's": { name: "Domino's", domain: "dominos.com" },
  pizzahut: { name: "Pizza Hut", domain: "pizzahut.com" },
  "pizza hut": { name: "Pizza Hut", domain: "pizzahut.com" },
  panera: { name: "Panera Bread", domain: "panerabread.com" },
  dunkin: { name: "Dunkin'", domain: "dunkindonuts.com" },
  "dunkin donuts": { name: "Dunkin'", domain: "dunkindonuts.com" },
  "chick-fil-a": { name: "Chick-fil-A", domain: "chick-fil-a.com" },
  chickfila: { name: "Chick-fil-A", domain: "chick-fil-a.com" },
};

/**
 * Clean up a merchant name extracted from a pattern match
 */
function cleanMerchantName(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9\s&'-]/g, " ") // Keep ampersands and apostrophes
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()); // Title case
}

/**
 * Calculate Levenshtein distance between two strings
 */
function levenshteinDistance(str1: string, str2: string): number {
  const m = str1.length;
  const n = str2.length;
  const dp: number[][] = Array(m + 1)
    .fill(null)
    .map(() => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (str1[i - 1] === str2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + 1);
      }
    }
  }

  return dp[m][n];
}

/**
 * Calculate similarity score between two strings (0-1)
 */
function calculateSimilarity(str1: string, str2: string): number {
  const s1 = str1.toLowerCase().trim();
  const s2 = str2.toLowerCase().trim();

  if (s1 === s2) return 1.0;

  const maxLength = Math.max(s1.length, s2.length);
  if (maxLength === 0) return 0.0;

  const distance = levenshteinDistance(s1, s2);
  return 1 - distance / maxLength;
}

/**
 * Try to extract merchant info using known patterns
 */
function extractFromPatterns(description: string): { name: string; domain?: string } | null {
  for (const { pattern, extract } of MERCHANT_PATTERNS) {
    const match = description.match(pattern);
    if (match) {
      const result = extract(match);
      if (result && result.name.length > 1) {
        return result;
      }
    }
  }
  return null;
}

/**
 * Try to match against known merchants using fuzzy matching
 */
function matchKnownMerchant(description: string): { name: string; domain?: string } | null {
  const normalized = description
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .trim();

  // Direct match first
  if (KNOWN_MERCHANTS[normalized]) {
    return KNOWN_MERCHANTS[normalized];
  }

  // Extract words and try matching
  const words = normalized.split(/\s+/);
  for (const word of words) {
    if (word.length > 2 && KNOWN_MERCHANTS[word]) {
      return KNOWN_MERCHANTS[word];
    }
  }

  // Fuzzy match against known merchants
  let bestMatch: { name: string; domain?: string; score: number } | null = null;
  for (const [key, merchant] of Object.entries(KNOWN_MERCHANTS)) {
    const score = calculateSimilarity(normalized, key);
    if (score > 0.85 && (!bestMatch || score > bestMatch.score)) {
      bestMatch = { ...merchant, score };
    }
  }

  return bestMatch ? { name: bestMatch.name, domain: bestMatch.domain } : null;
}

/**
 * Extract clean merchant name from description as fallback
 */
function extractCleanName(description: string): string {
  // Remove common prefixes/suffixes
  const cleaned = description
    .replace(/\b(?:pos|check|card|purchase|payment|debit|credit|transaction)\b/gi, "")
    .replace(/\d+/g, " ") // Remove numbers
    .replace(/\b(?:llc|inc|ltd|corp|co)\b\.?/gi, "") // Remove business suffixes
    .replace(/[^a-zA-Z0-9\s&'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Capitalize words
  return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
}

export interface ResolvedMerchant {
  name: string;
  domain?: string;
  confidence: "high" | "medium" | "low";
  source: "pattern" | "known" | "extracted";
}

/**
 * Resolve a merchant from a bank statement description
 */
export function resolveMerchant(description: string): ResolvedMerchant {
  // Try pattern matching first (highest confidence)
  const patternMatch = extractFromPatterns(description);
  if (patternMatch) {
    return {
      ...patternMatch,
      confidence: "high",
      source: "pattern",
    };
  }

  // Try known merchant matching
  const knownMatch = matchKnownMerchant(description);
  if (knownMatch) {
    return {
      ...knownMatch,
      confidence: "medium",
      source: "known",
    };
  }

  // Fallback: extract clean name
  const cleanName = extractCleanName(description);
  return {
    name: cleanName || description,
    confidence: "low",
    source: "extracted",
  };
}

/**
 * Result of merchant lookup or creation
 */
export interface MerchantResult {
  id: string;
  name: string;
  domain: string | null;
  logo_url: string | null;
  category: string | null;
  isNew: boolean;
}

const CACHE_MAX_SIZE = 1000;
const CACHE_TTL_MS = 10 * 60 * 1000;

interface CacheEntry {
  result: MerchantResult;
  timestamp: number;
}

function cacheGet(map: Map<string, CacheEntry>, key: string): MerchantResult | undefined {
  const entry = map.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    map.delete(key);
    return undefined;
  }
  return entry.result;
}

function cacheSet(map: Map<string, CacheEntry>, key: string, result: MerchantResult): void {
  if (map.size >= CACHE_MAX_SIZE) {
    const oldest = map.entries().next().value;
    if (oldest) map.delete(oldest[0]);
  }
  map.set(key, { result, timestamp: Date.now() });
}

/**
 * Cache for merchant lookups to avoid duplicate DB queries
 * Keyed by raw description text for fast repeat-lookup of identical descriptions
 */
const merchantCache = new Map<string, CacheEntry>();

/**
 * Secondary cache keyed by normalized merchant name.
 * Ensures different descriptions resolving to the same merchant ("UBER TRIP SF"
 * and "UBER TRIP NYC" both -> "Uber") always hit cache and skip AI enrichment.
 */
const merchantNameCache = new Map<string, CacheEntry>();

/**
 * Look up or create a merchant from a description
 * Uses caching to minimize database queries
 */
export async function lookupOrCreateMerchant(
  supabase: SupabaseClient<Database>,
  description: string,
): Promise<MerchantResult | null> {
  if (!description || description.trim().length === 0) {
    return null;
  }

  const trimmedDescription = description.trim();

  // Check description cache first
  const cachedDesc = cacheGet(merchantCache, trimmedDescription);
  if (cachedDesc) return cachedDesc;

  // Resolve merchant from description
  const resolved = resolveMerchant(trimmedDescription);

  // Check name-based cache (catches different descriptions mapping to same merchant)
  const cachedName = cacheGet(merchantNameCache, resolved.name);
  if (cachedName) {
    cacheSet(merchantCache, trimmedDescription, cachedName);
    return cachedName;
  }

  // Look up by exact name match
  const { data: existing } = await supabase
    .from("merchants")
    .select("id, name, domain, logo_url, category")
    .eq("name", resolved.name)
    .maybeSingle();

  if (existing) {
    const result: MerchantResult = { ...existing, isNew: false };
    cacheSet(merchantCache, trimmedDescription, result);
    cacheSet(merchantNameCache, resolved.name, result);
    return result;
  }

  // Enrich with AI-based category before creating
  const enrichedCategory = await enrichMerchantCategory(resolved.name, resolved.domain);

  // Create new merchant
  const newMerchant: TablesInsert<"merchants"> = {
    name: resolved.name,
    domain: resolved.domain || null,
    logo_url: null, // Will be populated later by logo service
    description: null,
    website_url: resolved.domain ? `https://${resolved.domain}` : null,
    category: enrichedCategory,
  };

  const { data: created, error } = await supabase
    .from("merchants")
    .insert(newMerchant)
    .select("id, name, domain, logo_url, category")
    .single();

  if (error) {
    // Unique violation (code 23505): another request created this merchant first.
    // Re-query by name to return the existing record instead of null.
    if ((error as { code?: string } | null)?.code === "23505") {
      const { data: existing } = await supabase
        .from("merchants")
        .select("id, name, domain, logo_url, category")
        .eq("name", resolved.name)
        .single();

      if (existing) {
        const result: MerchantResult = { ...existing, isNew: false };
        cacheSet(merchantCache, trimmedDescription, result);
        cacheSet(merchantNameCache, resolved.name, result);
        return result;
      }
    }

    console.error("Failed to create merchant:", error);
    return null;
  }

  const result: MerchantResult = { ...created, isNew: true };
  cacheSet(merchantCache, trimmedDescription, result);
  cacheSet(merchantNameCache, resolved.name, result);
  return result;
}

/**
 * Batch process multiple descriptions for merchants
 * More efficient than individual lookups
 */
export async function batchLookupOrCreateMerchants(
  supabase: SupabaseClient<Database>,
  descriptions: string[],
): Promise<Map<string, MerchantResult | null>> {
  const results = new Map<string, MerchantResult | null>();
  const uniqueDescriptions = [...new Set(descriptions.filter((d) => d && d.trim()))];

  // Process in parallel with concurrency limit
  const concurrencyLimit = 5;
  for (let i = 0; i < uniqueDescriptions.length; i += concurrencyLimit) {
    const batch = uniqueDescriptions.slice(i, i + concurrencyLimit);
    const batchResults = await Promise.all(
      batch.map(async (desc) => ({
        description: desc,
        merchant: await lookupOrCreateMerchant(supabase, desc),
      })),
    );

    for (const { description, merchant } of batchResults) {
      results.set(description, merchant);
    }
  }

  return results;
}

/**
 * Clear the merchant cache
 */
export function clearMerchantCache(): void {
  merchantCache.clear();
  merchantNameCache.clear();
}
