// Shared helper: verifies the caller is an active Admin and returns a service-role client.
import { createClient } from "npm:@supabase/supabase-js@2";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export async function requireAdmin(req: Request) {
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return { error: json({ error: "Not signed in" }, 401) };
  const { data: me } = await admin.from("team_profiles").select("role, is_active").eq("id", user.id).maybeSingle();
  if (!me || me.role !== "Admin" || !me.is_active) return { error: json({ error: "Admin only" }, 403) };
  return { admin, user };
}
