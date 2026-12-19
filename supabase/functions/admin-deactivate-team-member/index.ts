// Admin deactivates a team member: profile is_active = false and the auth account is banned (cannot sign in).
import { cors, json, requireAdmin } from "../_shared/admin.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const ctx = await requireAdmin(req); if (ctx.error) return ctx.error;
  const { user_id } = await req.json().catch(() => ({}));
  if (!user_id) return json({ error: "user_id is required" }, 400);
  if (user_id === ctx.user!.id) return json({ error: "You cannot deactivate your own account" }, 400);
  const { data: target } = await ctx.admin!.from("team_profiles").select("role").eq("id", user_id).maybeSingle();
  if (!target) return json({ error: "Team member not found" }, 404);
  if (target.role === "Admin") return json({ error: "An Admin account cannot be deactivated" }, 400);
  const { error } = await ctx.admin!.from("team_profiles").update({ is_active: false }).eq("id", user_id);
  if (error) return json({ error: error.message }, 500);
  await ctx.admin!.auth.admin.updateUserById(user_id, { ban_duration: "876000h" });
  return json({ message: "Team member deactivated" });
});
