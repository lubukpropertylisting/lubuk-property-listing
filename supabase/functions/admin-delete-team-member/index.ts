// Admin permanently deletes a team member. Only inactive, non-Admin members can be deleted.
import { cors, json, requireAdmin } from "../_shared/admin.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const ctx = await requireAdmin(req); if (ctx.error) return ctx.error;
  const { user_id } = await req.json().catch(() => ({}));
  if (!user_id) return json({ error: "user_id is required" }, 400);
  const { data: target } = await ctx.admin!.from("team_profiles").select("role, is_active").eq("id", user_id).maybeSingle();
  if (!target) return json({ error: "Team member not found" }, 404);
  if (target.role === "Admin") return json({ error: "An Admin account cannot be deleted" }, 400);
  if (target.is_active) return json({ error: "Deactivate the member before deleting" }, 400);
  await ctx.admin!.from("team_profiles").delete().eq("id", user_id);
  const { error } = await ctx.admin!.auth.admin.deleteUser(user_id);
  if (error) return json({ error: error.message }, 500);
  return json({ message: "Team member deleted" });
});
