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
    return new Response(JSON.stringify({ error: "Invalid expense ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const mode = (url.searchParams.get("mode") ?? "single") as DeleteMode;

  const { data: expense, error: fetchErr } = await supabase
    .from("expenses")
    .select("*")
    .eq("id", id)
    .single();

  if (fetchErr || !expense) {
    return new Response(JSON.stringify({ error: "Expense not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const recurringId = expense.recurring_expense_id;

  if (!recurringId || mode === "single") {
    const { error } = await supabase.from("expenses").delete().eq("id", id);

    if (error) {
      console.error("Error deleting expense:", error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (recurringId) {
      const { data: tmpl } = await supabase
        .from("recurring_expenses")
        .select("excluded_dates")
        .eq("id", recurringId)
        .single();

      if (tmpl) {
        const excluded = Array.isArray(tmpl.excluded_dates)
          ? (tmpl.excluded_dates as string[])
          : [];
        excluded.push(expense.expense_date);

        await supabase
          .from("recurring_expenses")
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
    // CASCADE on FK will delete all materialized expenses automatically
    const { error } = await supabase
      .from("recurring_expenses")
      .delete()
      .eq("id", recurringId);

    if (error) {
      console.error("Error deleting recurring expense:", error);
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
      .from("expenses")
      .delete()
      .eq("recurring_expense_id", recurringId)
      .gte("expense_date", expense.expense_date);

    if (delErr) {
      console.error("Error deleting future expenses:", delErr);
      return new Response(JSON.stringify({ error: delErr.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: tmpl } = await supabase
      .from("recurring_expenses")
      .select("start_date")
      .eq("id", recurringId)
      .single();

    if (tmpl) {
      const expDate = new Date(expense.expense_date + "T00:00:00");
      const dayBefore = new Date(expDate);
      dayBefore.setDate(dayBefore.getDate() - 1);
      const newEnd = dayBefore.toISOString().split("T")[0];

      if (newEnd < tmpl.start_date) {
        await supabase
          .from("recurring_expenses")
          .delete()
          .eq("id", recurringId);
      } else {
        await supabase
          .from("recurring_expenses")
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
