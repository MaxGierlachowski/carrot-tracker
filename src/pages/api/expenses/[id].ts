import type { APIRoute } from "astro";

import type { EditExpenseRequest, EditMode } from "@/lib/edit-types";

type DeleteMode = "single" | "all" | "future";

export const PUT: APIRoute = async ({ params, locals, request, url }) => {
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

  let body: EditExpenseRequest;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid request body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Validation
  if (!body.description || body.description.trim() === "") {
    return new Response(JSON.stringify({ error: "Description is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (typeof body.amount !== "number" || body.amount <= 0) {
    return new Response(JSON.stringify({ error: "Valid amount is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!body.category) {
    return new Response(JSON.stringify({ error: "Category is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const mode = (url.searchParams.get("mode") ?? "single") as EditMode;

  // Fetch existing expense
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

  const originalRecurringId = expense.recurring_expense_id;
  const isOriginallyRecurring = !!originalRecurringId;
  const wantsToBeRecurring = body.is_recurring;
  const isTypeConversion = isOriginallyRecurring !== wantsToBeRecurring;

  try {
    // CASE 1: Edit single instance only
    if (mode === "single") {
      if (!wantsToBeRecurring) {
        // Simple update of one-time expense or single recurring instance
        const updateData: Record<string, unknown> = {
          description: body.description,
          amount: body.amount,
          category: body.category,
          expense_date: body.expense_date,
          recurring_expense_id: null,
        };

        const { error: updateErr } = await supabase
          .from("expenses")
          .update(updateData)
          .eq("id", id);

        if (updateErr) throw updateErr;

        // If it was recurring, add this date to excluded_dates
        if (originalRecurringId) {
          const { data: tmpl } = await supabase
            .from("recurring_expenses")
            .select("excluded_dates")
            .eq("id", originalRecurringId)
            .single();

          if (tmpl) {
            const excluded = Array.isArray(tmpl.excluded_dates)
              ? (tmpl.excluded_dates as string[])
              : [];
            excluded.push(expense.expense_date);

            await supabase
              .from("recurring_expenses")
              .update({ excluded_dates: excluded })
              .eq("id", originalRecurringId);
          }
        }
      } else {
        // Converting to recurring - create new template
        const recurringData = {
          user_id: user.id,
          tracker_id: expense.tracker_id,
          description: body.description,
          amount: body.amount,
          category: body.category,
          frequency: body.frequency || "monthly",
          start_date: body.start_date || body.expense_date,
          end_date: body.end_date || null,
          excluded_dates: [],
        };

        const { data: newRecurring, error: recurringErr } = await supabase
          .from("recurring_expenses")
          .insert(recurringData)
          .select()
          .single();

        if (recurringErr) throw recurringErr;

        // Update expense to link to new recurring template
        const { error: updateErr } = await supabase
          .from("expenses")
          .update({
            description: body.description,
            amount: body.amount,
            category: body.category,
            expense_date: body.expense_date,
            recurring_expense_id: newRecurring.id,
          })
          .eq("id", id);

        if (updateErr) throw updateErr;

        // If it was part of another series, add date to excluded_dates
        if (originalRecurringId) {
          const { data: tmpl } = await supabase
            .from("recurring_expenses")
            .select("excluded_dates")
            .eq("id", originalRecurringId)
            .single();

          if (tmpl) {
            const excluded = Array.isArray(tmpl.excluded_dates)
              ? (tmpl.excluded_dates as string[])
              : [];
            excluded.push(expense.expense_date);

            await supabase
              .from("recurring_expenses")
              .update({ excluded_dates: excluded })
              .eq("id", originalRecurringId);
          }
        }
      }
    }

    // CASE 2 & 3: Edit series (all or future)
    if (mode === "all" || mode === "future") {
      if (!wantsToBeRecurring) {
        // Converting series to one-time entries
        if (mode === "all") {
          // Delete the template, keep all expenses as one-time
          if (originalRecurringId) {
            // First, update all expenses to remove recurring link
            const { error: updateErr } = await supabase
              .from("expenses")
              .update({ recurring_expense_id: null })
              .eq("recurring_expense_id", originalRecurringId);

            if (updateErr) throw updateErr;

            // Then delete the template
            const { error: deleteErr } = await supabase
              .from("recurring_expenses")
              .delete()
              .eq("id", originalRecurringId);

            if (deleteErr) throw deleteErr;
          }

          // Update the current expense
          const { error: updateErr } = await supabase
            .from("expenses")
            .update({
              description: body.description,
              amount: body.amount,
              category: body.category,
              expense_date: body.expense_date,
            })
            .eq("id", id);

          if (updateErr) throw updateErr;
        } else {
          // mode === "future" - only future occurrences become one-time
          if (originalRecurringId) {
            // Get the template to update end_date
            const { data: tmpl } = await supabase
              .from("recurring_expenses")
              .select("start_date")
              .eq("id", originalRecurringId)
              .single();

            if (tmpl) {
              const expDate = new Date(expense.expense_date + "T00:00:00");
              const dayBefore = new Date(expDate);
              dayBefore.setDate(dayBefore.getDate() - 1);
              const newEnd = dayBefore.toISOString().split("T")[0];

              if (newEnd < tmpl.start_date) {
                // Delete template if no valid dates remain
                await supabase.from("recurring_expenses").delete().eq("id", originalRecurringId);
              } else {
                // Update end_date
                await supabase
                  .from("recurring_expenses")
                  .update({ end_date: newEnd })
                  .eq("id", originalRecurringId);
              }
            }

            // Remove recurring link from future expenses
            await supabase
              .from("expenses")
              .update({ recurring_expense_id: null })
              .eq("recurring_expense_id", originalRecurringId)
              .gte("expense_date", expense.expense_date);
          }

          // Update the current expense
          const { error: updateErr } = await supabase
            .from("expenses")
            .update({
              description: body.description,
              amount: body.amount,
              category: body.category,
              expense_date: body.expense_date,
              recurring_expense_id: null,
            })
            .eq("id", id);

          if (updateErr) throw updateErr;
        }
      } else {
        // Editing or creating recurring series
        if (isTypeConversion || !originalRecurringId) {
          // Converting from one-time to recurring, or creating new series
          const recurringData = {
            user_id: user.id,
            tracker_id: expense.tracker_id,
            description: body.description,
            amount: body.amount,
            category: body.category,
            frequency: body.frequency || "monthly",
            start_date: body.start_date || body.expense_date,
            end_date: body.end_date || null,
            excluded_dates: [],
          };

          const { data: newRecurring, error: recurringErr } = await supabase
            .from("recurring_expenses")
            .insert(recurringData)
            .select()
            .single();

          if (recurringErr) throw recurringErr;

          // Update current expense to link to new template
          const { error: updateErr } = await supabase
            .from("expenses")
            .update({ recurring_expense_id: newRecurring.id })
            .eq("id", id);

          if (updateErr) throw updateErr;
        } else {
          // Editing existing recurring series
          if (mode === "all") {
            // Update the entire template
            const recurringUpdate = {
              description: body.description,
              amount: body.amount,
              category: body.category,
              frequency: body.frequency,
              start_date: body.start_date,
              end_date: body.end_date,
            };

            const { error: updateErr } = await supabase
              .from("recurring_expenses")
              .update(recurringUpdate)
              .eq("id", originalRecurringId);

            if (updateErr) throw updateErr;

            // Update all linked expenses with new values
            const { error: expensesUpdateErr } = await supabase
              .from("expenses")
              .update({
                description: body.description,
                amount: body.amount,
                category: body.category,
              })
              .eq("recurring_expense_id", originalRecurringId);

            if (expensesUpdateErr) throw expensesUpdateErr;
          } else {
            // mode === "future" - split the series
            // Get original template
            const { data: originalTmpl } = await supabase
              .from("recurring_expenses")
              .select("*")
              .eq("id", originalRecurringId)
              .single();

            if (originalTmpl) {
              const expDate = new Date(expense.expense_date + "T00:00:00");
              const dayBefore = new Date(expDate);
              dayBefore.setDate(dayBefore.getDate() - 1);
              const newEnd = dayBefore.toISOString().split("T")[0];

              if (newEnd < originalTmpl.start_date) {
                // Delete old template if no valid dates remain
                await supabase.from("recurring_expenses").delete().eq("id", originalRecurringId);
              } else {
                // Update old template's end_date
                await supabase
                  .from("recurring_expenses")
                  .update({ end_date: newEnd })
                  .eq("id", originalRecurringId);
              }

              // Create new template from current date
              const newRecurringData = {
                user_id: user.id,
                tracker_id: expense.tracker_id,
                description: body.description,
                amount: body.amount,
                category: body.category,
                frequency: body.frequency || originalTmpl.frequency,
                start_date: body.start_date || body.expense_date,
                end_date: body.end_date || originalTmpl.end_date,
                excluded_dates: [],
              };

              const { data: newRecurring, error: newRecurringErr } = await supabase
                .from("recurring_expenses")
                .insert(newRecurringData)
                .select()
                .single();

              if (newRecurringErr) throw newRecurringErr;

              // Update future expenses to link to new template
              await supabase
                .from("expenses")
                .update({
                  recurring_expense_id: newRecurring.id,
                  description: body.description,
                  amount: body.amount,
                  category: body.category,
                })
                .eq("recurring_expense_id", originalRecurringId)
                .gte("expense_date", expense.expense_date);
            }
          }
        }
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error updating expense:", error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown error occurred",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
};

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
    const { error } = await supabase.from("recurring_expenses").delete().eq("id", recurringId);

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
        await supabase.from("recurring_expenses").delete().eq("id", recurringId);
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
