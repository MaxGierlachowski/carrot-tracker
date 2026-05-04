import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

/**
 * Logo fetching service with Clearbit API integration
 * and fallback chain for reliable merchant logo retrieval.
 */

// Configuration
const CONFIG = {
	// Timeouts in milliseconds
	timeout: 5000,
	retryAttempts: 3,
	retryDelay: 1000,
	
	// Cache settings
	cacheMaxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

/**
 * Result of a logo fetch attempt
 */
export interface LogoResult {
	url: string;
	source: "clearbit" | "google" | "initials";
}

/**
 * In-memory cache for logo URLs to minimize API calls
 */
interface CacheEntry {
	url: string;
	source: "clearbit" | "google" | "initials";
	timestamp: number;
}

const logoCache = new Map<string, CacheEntry>();

/**
 * Sleep utility for retry delays
 */
function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetch with timeout wrapper
 */
async function fetchWithTimeout(
	url: string,
	timeoutMs: number,
): Promise<Response> {
	const controller = new AbortController();
	const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

	try {
		const response = await fetch(url, {
			signal: controller.signal,
			headers: {
				Accept: "image/png,image/jpeg,image/*;q=0.9,*/*;q=0.8",
			},
		});
		return response;
	} finally {
		clearTimeout(timeoutId);
	}
}

/**
 * Check if a URL returns a valid image
 */
async function isValidImageUrl(
	url: string,
	attempts = CONFIG.retryAttempts,
): Promise<boolean> {
	for (let i = 0; i < attempts; i++) {
		try {
			const response = await fetchWithTimeout(url, CONFIG.timeout);
			if (response.ok) {
				const contentType = response.headers.get("content-type");
				return contentType?.startsWith("image/") ?? false;
			}
		} catch (error) {
			if (i < attempts - 1) {
				await sleep(CONFIG.retryDelay * (i + 1));
			}
		}
	}
	return false;
}

/**
 * Generate Clearbit logo URL from domain
 */
function getClearbitUrl(domain: string): string {
	// Clean domain - remove protocol and path
	const cleanDomain = domain
		.replace(/^https?:\/\//, "")
		.replace(/\/.*$/, "")
		.replace(/^www\./, "");
	return `https://logo.clearbit.com/${cleanDomain}?size=128`;
}

/**
 * Generate Google favicon URL from domain
 */
function getGoogleFaviconUrl(domain: string): string {
	const cleanDomain = domain
		.replace(/^https?:\/\//, "")
		.replace(/\/.*$/, "")
		.replace(/^www\./, "");
	return `https://www.google.com/s2/favicons?domain=${cleanDomain}&sz=128`;
}

/**
 * Generate initials-based placeholder (not a URL, but a data structure)
 * This is returned when no logo can be fetched
 */
export function getInitialsPlaceholder(name: string): string {
	const initials = name
		.split(/\s+/)
		.map((word) => word[0])
		.filter(Boolean)
		.slice(0, 2)
		.join("")
		.toUpperCase();
	return initials || "?";
}

/**
 * Attempt to fetch logo from Clearbit
 */
async function tryClearbit(domain: string): Promise<LogoResult | null> {
	if (!domain) return null;

	const url = getClearbitUrl(domain);

	if (await isValidImageUrl(url)) {
		return { url, source: "clearbit" };
	}

	return null;
}

/**
 * Attempt to fetch logo from Google favicon service
 */
async function tryGoogleFavicon(domain: string): Promise<LogoResult | null> {
	if (!domain) return null;

	const url = getGoogleFaviconUrl(domain);

	if (await isValidImageUrl(url)) {
		return { url, source: "google" };
	}

	return null;
}

/**
 * Fetch merchant logo with fallback chain
 * 1. Try Clearbit Logo API
 * 2. Try Google Favicon service
 * 3. Return initials placeholder
 */
export async function fetchMerchantLogo(
	merchantName: string,
	domain?: string | null,
): Promise<LogoResult> {
	const cacheKey = domain || merchantName;

	// Check cache
	const cached = logoCache.get(cacheKey);
	if (cached && Date.now() - cached.timestamp < CONFIG.cacheMaxAge) {
		return { url: cached.url, source: cached.source };
	}

	// Try Clearbit if domain is available
	if (domain) {
		const clearbitResult = await tryClearbit(domain);
		if (clearbitResult) {
			logoCache.set(cacheKey, {
				url: clearbitResult.url,
				source: clearbitResult.source,
				timestamp: Date.now(),
			});
			return clearbitResult;
		}

		// Try Google as fallback
		const googleResult = await tryGoogleFavicon(domain);
		if (googleResult) {
			logoCache.set(cacheKey, {
				url: googleResult.url,
				source: googleResult.source,
				timestamp: Date.now(),
			});
			return googleResult;
		}
	}

	// Final fallback: initials
	const initials = getInitialsPlaceholder(merchantName);
	return { url: "", source: "initials" };
}

/**
 * Update merchant logo in database
 */
export async function updateMerchantLogo(
	supabase: SupabaseClient<Database>,
	merchantId: string,
	logoUrl: string | null,
): Promise<boolean> {
	const { error } = await supabase
		.from("merchants")
		.update({ logo_url: logoUrl, updated_at: new Date().toISOString() })
		.eq("id", merchantId);

	if (error) {
		console.error("Failed to update merchant logo:", error);
		return false;
	}

	return true;
}

/**
 * Fetch and update logo for a single merchant
 * Returns the logo URL that was set (or null if initials fallback)
 */
export async function fetchAndUpdateMerchantLogo(
	supabase: SupabaseClient<Database>,
	merchantId: string,
	merchantName: string,
	domain?: string | null,
): Promise<string | null> {
	const result = await fetchMerchantLogo(merchantName, domain);

	// Only update if we have an actual URL (not initials)
	if (result.source !== "initials") {
		await updateMerchantLogo(supabase, merchantId, result.url);
		return result.url;
	}

	return null;
}

/**
 * Result for batch logo fetching
 */
export interface BatchLogoResult {
	merchantId: string;
	success: boolean;
	logoUrl: string | null;
	source: "clearbit" | "google" | "initials";
}

/**
 * Batch fetch logos for multiple merchants
 * Implements throttling to avoid rate limits
 */
export async function batchFetchMerchantLogos(
	supabase: SupabaseClient<Database>,
	merchants: Array<{
		id: string;
		name: string;
		domain: string | null;
	}>,
	onProgress?: (completed: number, total: number) => void,
): Promise<BatchLogoResult[]> {
	const results: BatchLogoResult[] = [];
	const delayBetweenRequests = 100; // ms between API calls to avoid rate limits

	for (let i = 0; i < merchants.length; i++) {
		const merchant = merchants[i];

		try {
			const logoUrl = await fetchAndUpdateMerchantLogo(
				supabase,
				merchant.id,
				merchant.name,
				merchant.domain,
			);

			// Fetch the source from our internal result (re-fetch to get source info)
			const logoResult = await fetchMerchantLogo(merchant.name, merchant.domain);

			results.push({
				merchantId: merchant.id,
				success: logoResult.source !== "initials",
				logoUrl,
				source: logoResult.source,
			});
		} catch (error) {
			console.error(`Failed to fetch logo for ${merchant.name}:`, error);
			results.push({
				merchantId: merchant.id,
				success: false,
				logoUrl: null,
				source: "initials",
			});
		}

		// Report progress
		onProgress?.(i + 1, merchants.length);

		// Throttle to avoid rate limits
		if (i < merchants.length - 1) {
			await sleep(delayBetweenRequests);
		}
	}

	return results;
}

/**
 * Clear the logo cache
 */
export function clearLogoCache(): void {
	logoCache.clear();
}

/**
 * Get cache stats for debugging
 */
export function getLogoCacheStats(): { size: number; keys: string[] } {
	return {
		size: logoCache.size,
		keys: [...logoCache.keys()],
	};
}

/**
 * Predefined common merchant domains for better resolution
 */
export const COMMON_MERCHANT_DOMAINS: Record<string, string> = {
	"Amazon": "amazon.com",
	"Uber": "uber.com",
	"Uber Eats": "ubereats.com",
	"Lyft": "lyft.com",
	"DoorDash": "doordash.com",
	"Grubhub": "grubhub.com",
	"Starbucks": "starbucks.com",
	"McDonald's": "mcdonalds.com",
	"Chipotle": "chipotle.com",
	"Target": "target.com",
	"Walmart": "walmart.com",
	"Costco": "costco.com",
	"Best Buy": "bestbuy.com",
	"Apple": "apple.com",
	"Google": "google.com",
	"Netflix": "netflix.com",
	"Spotify": "spotify.com",
	"Nike": "nike.com",
	"Adidas": "adidas.com",
	"Whole Foods": "wholefoodsmarket.com",
	"Trader Joe's": "traderjoes.com",
	"CVS Pharmacy": "cvs.com",
	"Walgreens": "walgreens.com",
	"Shell": "shell.com",
	"BP": "bp.com",
	"Exxon": "exxon.com",
	"Chevron": "chevron.com",
	"7-Eleven": "7-eleven.com",
};

/**
 * Try to get domain from merchant name using common mappings
 */
export function getDomainFromName(name: string): string | null {
	// Direct lookup
	if (COMMON_MERCHANT_DOMAINS[name]) {
		return COMMON_MERCHANT_DOMAINS[name];
	}

	// Case-insensitive lookup
	const normalized = name.toLowerCase();
	for (const [key, domain] of Object.entries(COMMON_MERCHANT_DOMAINS)) {
		if (key.toLowerCase() === normalized) {
			return domain;
		}
	}

	return null;
}
