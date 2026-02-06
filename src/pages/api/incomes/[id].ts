/**
 * Single Income API Endpoint
 *
 * DELETE /api/incomes/:id - Delete an income by ID
 *
 * All Supabase calls are made server-side using the verified authenticated user.
 * RLS policies enforce data isolation at the database level.
 */

import type { APIRoute } from "astro";

export const DELETE: APIRoute = async ({ params, locals }) => {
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

  // RLS ensures users can only delete their own incomes
  const { error } = await supabase.from("incomes").delete().eq("id", id);

  if (error) {
    console.error("Error deleting income:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
