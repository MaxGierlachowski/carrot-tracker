import type { APIRoute } from "astro";
import OpenAI from "openai";

const envBaseURL = import.meta.env.LITELLM_BASE_URL as string | undefined;
const envApiKey = import.meta.env.LITELLM_API_KEY as string | undefined;
const modelsTimeout = 8000;

export const GET: APIRoute = async ({ locals, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ models: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const trackerIdCookie = cookies.get("current_tracker_id");
  const trackerId = trackerIdCookie ? parseInt(trackerIdCookie.value, 10) : null;

  if (!trackerId || isNaN(trackerId)) {
    return new Response(JSON.stringify({ models: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const { data: membership, error: membershipError } = await supabase
      .from("tracker_memberships")
      .select("role")
      .eq("tracker_id", trackerId)
      .eq("user_id", user.id)
      .single();

    if (membershipError || !membership) {
      return new Response(JSON.stringify({ error: "Access denied to this tracker" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: settings } = await supabase
      .from("tracker_settings")
      .select("ai_base_url, ai_api_key")
      .eq("tracker_id", trackerId)
      .maybeSingle();

    const baseURL = settings?.ai_base_url || envBaseURL;
    const apiKey = settings?.ai_api_key || envApiKey;

    if (!baseURL || !apiKey) {
      return new Response(JSON.stringify({ models: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const client = new OpenAI({
      baseURL,
      apiKey,
      timeout: modelsTimeout,
      maxRetries: 1,
    });

    const response = await client.models.list();
    const models = (response.data ?? [])
      .filter((m): m is { id: string } & (typeof m) => !!m.id)
      .map((m) => ({ id: m.id }))
      .sort((a, b) => a.id.localeCompare(b.id));

    return new Response(JSON.stringify({ models }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching models:", error instanceof Error ? error.message : error);
    return new Response(JSON.stringify({ models: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
};
