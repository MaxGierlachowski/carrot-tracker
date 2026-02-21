import type { APIRoute } from "astro";

type DeleteMode = "single" | "all" | "future";

export const DELETE: APIRoute = async ({ params, locals, url }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const id = Number(params.id);
  if (isNaN(id)) {
    return new Response(JSON.stringify({ error: "Invalid income ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const mode = (url.searchParams.get("mode") ?? "single") as DeleteMode;

  const { data: income, error: fetchErr } = await supabase
    .from("incomes")
    .select("*")
    .eq("id", id)
    .single();

  if (fetchErr || !income) {
    return new Response(JSON.stringify({ error: "Income not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const recurringId = income.recurring_income_id;

  if (!recurringId || mode === "single") {
    const { error } = await supabase.from("incomes").delete().eq("id", id);

    if (error) {
      console.error("Error deleting income:", error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (recurringId) {
      const { data: tmpl } = await supabase
        .from("recurring_incomes")
        .select("excluded_dates")
        .eq("id", recurringId)
        .single();

      if (tmpl) {
        const excluded = Array.isArray(tmpl.excluded_dates)
          ? (tmpl.excluded_dates as string[])
          : [];
        excluded.push(income.income_date);

        await supabase
          .from("recurring_incomes")
          .update({ excluded_dates: excluded })
          .eq("id", recurringId);
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (mode === "all") {
    const { error } = await supabase
      .from("recurring_incomes")
      .delete()
      .eq("id", recurringId);

    if (error) {
      console.error("Error deleting recurring income:", error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (mode === "future") {
    const { error: delErr } = await supabase
      .from("incomes")
      .delete()
      .eq("recurring_income_id", recurringId)
      .gte("income_date", income.income_date);

    if (delErr) {
      console.error("Error deleting future incomes:", delErr);
      return new Response(JSON.stringify({ error: delErr.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: tmpl } = await supabase
      .from("recurring_incomes")
      .select("start_date")
      .eq("id", recurringId)
      .single();

    if (tmpl) {
      const incDate = new Date(income.income_date + "T00:00:00");
      const dayBefore = new Date(incDate);
      dayBefore.setDate(dayBefore.getDate() - 1);
      const newEnd = dayBefore.toISOString().split("T")[0];

      if (newEnd < tmpl.start_date) {
        await supabase
          .from("recurring_incomes")
          .delete()
          .eq("id", recurringId);
      } else {
        await supabase
          .from("recurring_incomes")
          .update({ end_date: newEnd })
          .eq("id", recurringId);
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ error: "Invalid delete mode" }), {
    status: 400,
    headers: { "Content-Type": "application/json" },
  });
};
