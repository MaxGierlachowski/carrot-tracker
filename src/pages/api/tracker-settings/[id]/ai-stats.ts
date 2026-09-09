import type { APIRoute } from "astro";

interface DailyPoint {
  date: string;
  categorized: number;
  corrected: number;
  correct: number;
  accuracy: number | null;
  avgConfidence: number | null;
}

interface AIStatsResponse {
  tracker_id: number;
  period_days: number;
  overall: {
    total_categorized: number;
    total_corrected: number;
    total_correct: number;
    accuracy: number | null;
    avg_confidence: number | null;
  };
  daily: DailyPoint[];
}

function generateDateRange(days: number): string[] {
  const dates: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

function toDateKey(isoString: string): string {
  return new Date(isoString).toISOString().slice(0, 10);
}

export const GET: APIRoute = async ({ params, request, locals }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const trackerId = parseInt(params.id!, 10);
  if (!trackerId || isNaN(trackerId)) {
    return new Response(JSON.stringify({ error: "Invalid tracker ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const url = new URL(request.url);
  const daysParam = url.searchParams.get("days") || "30";
  const days = [7, 30, 90].includes(parseInt(daysParam, 10)) ? parseInt(daysParam, 10) : 30;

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

    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - days);

    const { data: logs, error: logsError } = await supabase
      .from("categorization_log")
      .select("ai_category, ai_confidence, user_corrected_category, created_at")
      .eq("tracker_id", trackerId)
      .gte("created_at", sinceDate.toISOString())
      .order("created_at", { ascending: false });

    if (logsError) {
      console.error("Error fetching categorization logs:", logsError);
      return new Response(JSON.stringify({ error: logsError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const dateRange = generateDateRange(days);
    const dayMap = new Map<
      string,
      {
        categorized: number;
        corrected: number;
        correct: number;
        confidenceSum: number;
        confidenceCount: number;
      }
    >();

    for (const date of dateRange) {
      dayMap.set(date, {
        categorized: 0,
        corrected: 0,
        correct: 0,
        confidenceSum: 0,
        confidenceCount: 0,
      });
    }

    let totalCategorized = 0;
    let totalCorrected = 0;
    let totalCorrect = 0;
    let overallConfidenceSum = 0;
    let overallConfidenceCount = 0;

    for (const log of logs ?? []) {
      const dateKey = toDateKey(log.created_at);
      const day = dayMap.get(dateKey);

      totalCategorized++;

      if (log.ai_confidence != null && isFinite(Number(log.ai_confidence))) {
        overallConfidenceSum += Number(log.ai_confidence);
        overallConfidenceCount++;
      }

      if (day) {
        day.categorized++;
        if (log.ai_confidence != null && isFinite(Number(log.ai_confidence))) {
          day.confidenceSum += Number(log.ai_confidence);
          day.confidenceCount++;
        }
      }

      if (log.user_corrected_category !== null) {
        totalCorrected++;

        if (day) {
          day.corrected++;
        }

        if (log.user_corrected_category === log.ai_category) {
          totalCorrect++;

          if (day) {
            day.correct++;
          }
        }
      }
    }

    const overallAccuracy =
      totalCorrected > 0 ? Math.round((totalCorrect / totalCorrected) * 10000) / 100 : null;

    const overallAvgConfidence =
      overallConfidenceCount > 0
        ? Math.round((overallConfidenceSum / overallConfidenceCount) * 10000) / 100
        : null;

    const daily: DailyPoint[] = dateRange.map((date) => {
      const d = dayMap.get(date) ?? {
        categorized: 0,
        corrected: 0,
        correct: 0,
        confidenceSum: 0,
        confidenceCount: 0,
      };
      return {
        date,
        categorized: d.categorized,
        corrected: d.corrected,
        correct: d.correct,
        accuracy: d.corrected > 0 ? Math.round((d.correct / d.corrected) * 10000) / 100 : null,
        avgConfidence:
          d.confidenceCount > 0
            ? Math.round((d.confidenceSum / d.confidenceCount) * 10000) / 100
            : null,
      };
    });

    const response: AIStatsResponse = {
      tracker_id: trackerId,
      period_days: days,
      overall: {
        total_categorized: totalCategorized,
        total_corrected: totalCorrected,
        total_correct: totalCorrect,
        accuracy: overallAccuracy,
        avg_confidence: overallAvgConfidence,
      },
      daily,
    };

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error computing AI stats:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
