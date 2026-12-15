/**
 * Per-tracker settings.
 *
 * Always accessed with the superuser client: the collection is unreachable for
 * ordinary users because it stores the tracker's AI API key in clear text.
 */
import type PocketBase from "pocketbase";

import type { Id, TrackerSettings } from "@/shared/types";

import { orNull } from "../db/errors";
import { f } from "../db/filter";

interface SettingsRecord {
  id: string;
  tracker: string;
  ai_enabled: boolean;
  ai_model: string;
  ai_custom_prompt: string;
  ai_base_url: string;
  ai_api_key: string;
}

export interface TrackerSettingsInput {
  aiEnabled?: boolean;
  aiModel?: string | null;
  aiCustomPrompt?: string | null;
  aiBaseUrl?: string | null;
  aiApiKey?: string;
}

const COLLECTION = "tracker_settings";

const DEFAULTS: TrackerSettings = {
  aiEnabled: false,
  aiModel: null,
  aiCustomPrompt: null,
  aiBaseUrl: null,
  hasApiKey: false,
};

const toSettings = (r: SettingsRecord): TrackerSettings => ({
  aiEnabled: Boolean(r.ai_enabled),
  aiModel: r.ai_model || null,
  aiCustomPrompt: r.ai_custom_prompt || null,
  aiBaseUrl: r.ai_base_url || null,
  hasApiKey: Boolean(r.ai_api_key),
});

export function raw(adminPb: PocketBase, trackerId: Id): Promise<SettingsRecord | null> {
  return orNull(
    adminPb
      .collection(COLLECTION)
      .getFirstListItem<SettingsRecord>(f("tracker = {:tracker}", { tracker: trackerId })),
  );
}

export async function get(adminPb: PocketBase, trackerId: Id): Promise<TrackerSettings> {
  const rec = await raw(adminPb, trackerId);
  return rec ? toSettings(rec) : { ...DEFAULTS };
}

/** Includes the API key. Only the AI service may call this. */
export async function getSecret(
  adminPb: PocketBase,
  trackerId: Id,
): Promise<{ baseUrl: string | null; apiKey: string | null; model: string | null }> {
  const rec = await raw(adminPb, trackerId);
  return {
    baseUrl: rec?.ai_base_url || null,
    apiKey: rec?.ai_api_key || null,
    model: rec?.ai_model || null,
  };
}

export async function upsert(
  adminPb: PocketBase,
  trackerId: Id,
  data: TrackerSettingsInput,
): Promise<TrackerSettings> {
  const body: Record<string, unknown> = {};
  if (data.aiEnabled !== undefined) body.ai_enabled = data.aiEnabled;
  if (data.aiModel !== undefined) body.ai_model = data.aiModel ?? "";
  if (data.aiCustomPrompt !== undefined) body.ai_custom_prompt = data.aiCustomPrompt ?? "";
  if (data.aiBaseUrl !== undefined) body.ai_base_url = data.aiBaseUrl ?? "";
  if (data.aiApiKey !== undefined) body.ai_api_key = data.aiApiKey;

  const existing = await raw(adminPb, trackerId);
  const rec = existing
    ? await adminPb.collection(COLLECTION).update<SettingsRecord>(existing.id, body)
    : await adminPb.collection(COLLECTION).create<SettingsRecord>({ tracker: trackerId, ...body });
  return toSettings(rec);
}
