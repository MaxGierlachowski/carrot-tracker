/**
 * Which model endpoint a tracker's AI calls go to, and with which key.
 *
 * The operator's LITELLM key only ever goes to the operator's LITELLM base
 * URL. A tracker owner who configures their own base URL must also bring
 * their own key: otherwise anyone owning a tracker could point the app at a
 * server they control and collect the operator's key from the
 * Authorization header.
 *
 * A custom base URL is also a server-side request to an address a user
 * chose, so it must be public HTTPS: no loopback, private, link-local or
 * single-label hosts that would reach the app's own network.
 *
 * Pure, so the rules are unit-tested without an environment.
 */
import { type Message, msg } from "@/lib/i18n";

export interface AiEndpoint {
  baseURL: string;
  apiKey: string;
  model: string;
  /** True when the tracker supplied the base URL. */
  isCustom: boolean;
}

export interface ServerAiConfig {
  baseUrl?: string | null;
  apiKey?: string | null;
  model?: string | null;
}

export interface TrackerAiConfig {
  baseUrl?: string | null;
  apiKey?: string | null;
  model?: string | null;
}

export const DEFAULT_MODEL = "gpt-4o-mini";

const trimSlash = (url: string) => url.trim().replace(/\/+$/, "");

/** Private, loopback and link-local IPv4/IPv6 literals. */
function isPrivateAddress(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (h === "::1" || h === "::" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80"))
    return true;
  if (h.startsWith("::ffff:")) {
    // IPv4-mapped; URL normalizes 127.0.0.1 to the hex form 7f00:1.
    const rest = h.slice(7);
    const hex = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(rest);
    if (!hex) return isPrivateAddress(rest);
    const [hi, lo] = [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16)];
    return isPrivateAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

/** Null when the URL may be called from the server, else why not. */
export function unsafeBaseUrlReason(raw: string): Message | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return msg("The base URL is not a URL.");
  }
  if (url.protocol !== "https:") return msg("The base URL must use https.");
  if (url.username || url.password) return msg("The base URL must not contain credentials.");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost"))
    return msg("The base URL points at this server.");
  if (!host.includes(".") && !host.includes(":"))
    return msg("The base URL is not a public host name.");
  if (/\.(local|internal|lan|home|intranet)$/.test(host))
    return msg("The base URL is not a public host name.");
  if (isPrivateAddress(host)) return msg("The base URL points at a private address.");
  return null;
}

/**
 * The endpoint to use, or null when AI cannot run for this tracker:
 * - own base URL: needs its own key and must be safe; the server key is only
 *   reused when it is in fact the server's own URL;
 * - no own base URL: the server URL, with the tracker's key if it set one.
 */
export function chooseEndpoint(
  tracker: TrackerAiConfig,
  server: ServerAiConfig,
): AiEndpoint | null {
  const model = tracker.model?.trim() || server.model?.trim() || DEFAULT_MODEL;
  const serverUrl = server.baseUrl ? trimSlash(server.baseUrl) : null;
  const ownUrl = tracker.baseUrl ? trimSlash(tracker.baseUrl) : null;

  if (ownUrl && ownUrl !== serverUrl) {
    if (!tracker.apiKey || unsafeBaseUrlReason(ownUrl)) return null;
    return { baseURL: ownUrl, apiKey: tracker.apiKey, model, isCustom: true };
  }

  const apiKey = tracker.apiKey || server.apiKey;
  if (!serverUrl || !apiKey) return null;
  return { baseURL: serverUrl, apiKey, model, isCustom: false };
}
