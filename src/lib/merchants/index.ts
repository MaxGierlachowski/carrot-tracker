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

// Category constants
export {
	MERCHANT_CATEGORIES,
	isValidMerchantCategory,
} from "./categories";

// Enrichment service
export {
	enrichMerchantCategory,
} from "./enrichment";

// Inheritance service (post-process step)
export {
	shouldInheritFromMerchant,
	inheritCategoryFromMerchant,
	isValidCategoryForType,
	type InheritInput,
} from "./inheritance";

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
