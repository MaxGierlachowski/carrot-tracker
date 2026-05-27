/**
 * Merchant services module
 * 
 * Provides merchant resolution and logo fetching capabilities
 * for enriching transaction data with merchant information.
 */

// Resolution service
export {
	resolveMerchant,
	lookupOrCreateMerchant,
	batchLookupOrCreateMerchants,
	clearMerchantCache,
	getMerchantCacheStats,
	type ResolvedMerchant,
	type MerchantResult,
} from "./resolution";

// Enrichment service
export {
	enrichMerchantCategory,
	isValidMerchantCategory,
	MERCHANT_CATEGORIES,
} from "./enrichment";

// Logo service
export {
	fetchMerchantLogo,
	fetchAndUpdateMerchantLogo,
	updateMerchantLogo,
	batchFetchMerchantLogos,
	getInitialsPlaceholder,
	getDomainFromName,
	clearLogoCache,
	getLogoCacheStats,
	COMMON_MERCHANT_DOMAINS,
	type LogoResult,
	type BatchLogoResult,
} from "./logos";
