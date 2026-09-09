import type { APIRoute } from "astro";

export const POST: APIRoute = async ({ locals }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Delete all expenses for this user
    const { error: expensesError } = await supabase
      .from("expenses")
      .delete()
      .eq("user_id", user.id);

    if (expensesError) {
      console.error("Error deleting expenses:", expensesError);
      return new Response(
        JSON.stringify({ error: `Failed to delete expenses: ${expensesError.message}` }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    // Delete all incomes for this user
    const { error: incomesError } = await supabase.from("incomes").delete().eq("user_id", user.id);

    if (incomesError) {
      console.error("Error deleting incomes:", incomesError);
      return new Response(
        JSON.stringify({ error: `Failed to delete incomes: ${incomesError.message}` }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    // Dispatch events to refresh the UI
    return new Response(
      JSON.stringify({
        data: {
          message: "All expenses and incomes deleted successfully",
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Error clearing data:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
