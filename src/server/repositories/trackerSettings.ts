/**
 * Per-tracker settings.
 *
 * Always accessed with the superuser client: the collection is unreachable for
 * ordinary users because it stores the tracker's LiteLLM and Jev API keys.
 * Both are encrypted at rest (see ../secrets.ts) and only leave this module
 * decrypted through `getAiConfig`, for the AI service; everything else sees
 * whether a key is set and its last four characters.
 */
import type PocketBase from "pocketbase";

import { env } from "@/server/env";
import type { AiProviderChoice, Id, TrackerSettings } from "@/shared/types";

import { orNull } from "../db/errors";
import { f } from "../db/filter";
import { decryptSecret, encryptSecret, isEncrypted, keysFrom, maskSecret } from "../secrets";

interface SettingsRecord {
  id: string;
  tracker: string;
  ai_enabled: boolean;
  ai_model: string;
  ai_custom_prompt: string;
  ai_base_url: string;
  ai_api_key: string;
  ai_provider?: string;
  jev_model?: string;
  jev_api_key?: string;
}

export interface TrackerSettingsInput {
  aiEnabled?: boolean;
  aiProvider?: AiProviderChoice;
  aiModel?: string | null;
  aiCustomPrompt?: string | null;
  aiBaseUrl?: string | null;
  /** Empty or omitted keeps the stored key. */
  aiApiKey?: string;
  removeApiKey?: boolean;
  jevModel?: string | null;
  /** Empty or omitted keeps the stored key. */
  jevApiKey?: string;
  removeJevKey?: boolean;
}

/** A tracker's AI settings with its keys decrypted. Server-side only. */
export interface StoredAiConfig {
  enabled: boolean;
  provider: AiProviderChoice;
  customInstructions: string | null;
  litellm: { baseUrl: string | null; apiKey: string | null; model: string | null };
  jev: { apiKey: string | null; model: string | null };
}

const COLLECTION = "tracker_settings";
const keys = () => keysFrom(env);

const providerOf = (value: string | undefined): AiProviderChoice =>
  value === "litellm" || value === "jev" ? value : "auto";

/** A stored key in the clear, or null. Never logs the value. */
function reveal(stored: string | undefined, trackerId: string, field: string): string | null {
  if (!stored) return null;
  const plain = decryptSecret(stored, keys());
  if (plain === null) console.warn(`[settings] ${field} of tracker ${trackerId} is unreadable`);
  return plain;
}

function toSettings(r: SettingsRecord | null): TrackerSettings {
  const llmKey = r ? reveal(r.ai_api_key, r.tracker, "ai_api_key") : null;
  const jevKey = r ? reveal(r.jev_api_key, r.tracker, "jev_api_key") : null;
  return {
    aiEnabled: Boolean(r?.ai_enabled),
    aiProvider: providerOf(r?.ai_provider),
    aiModel: r?.ai_model || null,
    aiCustomPrompt: r?.ai_custom_prompt || null,
    aiBaseUrl: r?.ai_base_url || null,
    hasApiKey: Boolean(llmKey),
    apiKeyHint: maskSecret(llmKey),
    jevModel: r?.jev_model || null,
    hasJevKey: Boolean(jevKey),
    jevKeyHint: maskSecret(jevKey),
  };
}

function raw(adminPb: PocketBase, trackerId: Id): Promise<SettingsRecord | null> {
  return orNull(
    adminPb
      .collection(COLLECTION)
      .getFirstListItem<SettingsRecord>(f("tracker = {:tracker}", { tracker: trackerId })),
  );
}

export async function get(adminPb: PocketBase, trackerId: Id): Promise<TrackerSettings> {
  return toSettings(await raw(adminPb, trackerId));
}

/** Includes the API keys. Only the AI service may call this. */
export async function getAiConfig(adminPb: PocketBase, trackerId: Id): Promise<StoredAiConfig> {
  const r = await raw(adminPb, trackerId);
  return {
    enabled: Boolean(r?.ai_enabled),
    provider: providerOf(r?.ai_provider),
    customInstructions: r?.ai_custom_prompt || null,
    litellm: {
      baseUrl: r?.ai_base_url || null,
      apiKey: reveal(r?.ai_api_key, trackerId, "ai_api_key"),
      model: r?.ai_model || null,
    },
    jev: {
      apiKey: reveal(r?.jev_api_key, trackerId, "jev_api_key"),
      model: r?.jev_model || null,
    },
  };
}

/** The stored value for a key field: encrypted, cleared, or untouched (undefined). */
function keyUpdate(value: string | undefined, remove: boolean | undefined): string | undefined {
  if (remove) return "";
  const key = value?.trim();
  return key ? encryptSecret(key, keys()) : undefined;
}

export async function upsert(
  adminPb: PocketBase,
  trackerId: Id,
  data: TrackerSettingsInput,
): Promise<TrackerSettings> {
  const body: Record<string, unknown> = {};
  if (data.aiEnabled !== undefined) body.ai_enabled = data.aiEnabled;
  if (data.aiProvider !== undefined) body.ai_provider = data.aiProvider;
  if (data.aiModel !== undefined) body.ai_model = data.aiModel ?? "";
  if (data.aiCustomPrompt !== undefined) body.ai_custom_prompt = data.aiCustomPrompt ?? "";
  if (data.aiBaseUrl !== undefined) body.ai_base_url = data.aiBaseUrl ?? "";
  if (data.jevModel !== undefined) body.jev_model = data.jevModel ?? "";
  const llmKey = keyUpdate(data.aiApiKey, data.removeApiKey);
  if (llmKey !== undefined) body.ai_api_key = llmKey;
  const jevKey = keyUpdate(data.jevApiKey, data.removeJevKey);
  if (jevKey !== undefined) body.jev_api_key = jevKey;

  const existing = await raw(adminPb, trackerId);
  // A key saved before encryption moves to its encrypted form on this save.
  if (existing) {
    const kept = [
      ["ai_api_key", existing.ai_api_key],
      ["jev_api_key", existing.jev_api_key],
    ] as const;
    for (const [field, stored] of kept) {
      if (body[field] === undefined && stored && !isEncrypted(stored)) {
        body[field] = encryptSecret(stored, keys());
      }
    }
  }
  const rec = existing
    ? await adminPb.collection(COLLECTION).update<SettingsRecord>(existing.id, body)
    : await adminPb.collection(COLLECTION).create<SettingsRecord>({ tracker: trackerId, ...body });
  return toSettings(rec);
}
