/**
 * Merchant logos from free, key-less favicon services.
 *
 * Clearbit's free logo API is gone, so logos come from Google's favicon
 * service, with DuckDuckGo's as the second opinion. Both answer 404 for a
 * domain they know nothing about, which is how a missing logo is detected.
 */

const TIMEOUT_MS = 5000;

const clean = (domain: string) =>
  domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");

export function googleFaviconUrl(domain: string): string {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(clean(domain))}&sz=128`;
}

export function duckDuckGoIconUrl(domain: string): string {
  return `https://icons.duckduckgo.com/ip3/${encodeURIComponent(clean(domain))}.ico`;
}

/** The URL stored when a merchant is created; verified later by the backfill. */
export function logoUrlFor(domain: string | null | undefined): string | null {
  return domain ? googleFaviconUrl(domain) : null;
}

type Probe = "found" | "missing" | "unknown";

async function probe(url: string, fetchImpl: typeof fetch): Promise<Probe> {
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok && (res.headers.get("content-type") ?? "").startsWith("image/")) return "found";
    if (res.status === 404 || res.ok) return "missing";
    return "unknown";
  } catch {
    // Offline or blocked: says nothing about the domain.
    return "unknown";
  }
}

/**
 * A logo URL for the domain, or null when both services say they have none.
 * When neither can be reached the Google URL is returned unverified: the
 * browser will load it, and a later backfill can check again.
 */
export async function findLogo(
  domain: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const google = googleFaviconUrl(domain);
  const first = await probe(google, fetchImpl);
  if (first === "found") return google;

  const ddg = duckDuckGoIconUrl(domain);
  const second = await probe(ddg, fetchImpl);
  if (second === "found") return ddg;

  return first === "missing" && second === "missing" ? null : google;
}
