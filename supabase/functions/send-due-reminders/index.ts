// Supabase Edge Function: send-due-reminders
// Sends due reminders to WhatsApp automatically through the WhatsApp Business Cloud API (Meta).
// Runs every 15 minutes from pg_cron (see README). Same schedule as the app:
//   Appointment Viewing / Team Meeting : 1 day & 3 hours before
//   Monthly Rental Payment             : X days before the due day (leadDays)
//   Tenancy Agreement Renewal          : 2 months, 1 month, 1 week before end date
// Required secrets (supabase secrets set ...):
//   WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE (default "dt_reminder"), WHATSAPP_LANG (default "ms"),
//   CRON_SECRET (any long random string; the cron job sends it as x-cron-secret)
// The template must be approved in Meta Business Manager with 4 body variables:
//   {{1}} recipient name, {{2}} reminder type, {{3}} property / meeting title, {{4}} date & time / details
import { createClient } from "npm:@supabase/supabase-js@2";

const TZ = "+08:00"; // Malaysia time
const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const pad = (n: number) => String(n).padStart(2, "0");
const at = (d: string, t = "09:00") => new Date(`${d}T${(t || "09:00").slice(0, 5)}:00${TZ}`);
const waNum = (p?: string) => { let s = String(p || "").replace(/\D/g, ""); if (s.startsWith("0")) s = "6" + s; return s.length >= 9 ? s : ""; };
const ddmmyy = (d?: string) => (d ? d.split("-").reverse().join("/") : "");

type Item = Record<string, any> & { id: string; type: string };

function triggers(it: Item) {
  const out: { key: string; at: Date }[] = [];
  if ((it.type === "Appointment Viewing" || it.type === "Team Meeting") && it.date) {
    const t = at(it.date, it.time).getTime();
    out.push({ key: "d1", at: new Date(t - 864e5) }, { key: "h3", at: new Date(t - 3 * 36e5) });
  } else if (it.type === "Monthly Rental Payment" && it.dueDay) {
    const now = new Date(Date.now() + 8 * 36e5); // MY calendar
    for (let off = -1; off <= 1; off++) {
      const y = now.getUTCFullYear(), m = now.getUTCMonth() + off;
      const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      const first = new Date(Date.UTC(y, m, 1));
      const iso = `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}-${pad(Math.min(Number(it.dueDay), dim))}`;
      const due = at(iso, "09:00");
      out.push({ key: `m-${iso.slice(0, 7)}`, at: new Date(due.getTime() - (Number(it.leadDays) || 0) * 864e5) });
    }
  } else if (it.type === "Tenancy Agreement Renewal" && it.endDate) {
    const e = at(it.endDate);
    const m2 = new Date(e); m2.setUTCMonth(m2.getUTCMonth() - 2);
    const m1 = new Date(e); m1.setUTCMonth(m1.getUTCMonth() - 1);
    out.push({ key: "r2m", at: m2 }, { key: "r1m", at: m1 }, { key: "r1w", at: new Date(e.getTime() - 7 * 864e5) });
  }
  return out;
}

function recipients(it: Item) {
  if (it.type === "Appointment Viewing") return (it.recipients || []).map((p: string, i: number) => ({ phone: waNum(p), name: i === 1 ? (it.names?.[1] || "Tuan/Puan") : (it.names?.[0] || "Agent") }));
  if (it.type === "Team Meeting") return (it.recipients || []).map((p: string) => ({ phone: waNum(p), name: "Team Diamond" }));
  return [{ phone: waNum(it.phone), name: it.tenant || "Tuan/Puan" }, { phone: waNum(it.agentPhone), name: "Agent" }];
}

function details(it: Item) {
  if (it.type === "Monthly Rental Payment") return `RM ${Number(it.amount || 0).toFixed(2)} - bayaran sebelum ${it.dueDay} haribulan`;
  if (it.type === "Tenancy Agreement Renewal") return `Tenancy tamat ${ddmmyy(it.endDate)}`;
  return `${ddmmyy(it.date)} ${it.time || ""}${it.venue ? " - " + it.venue : ""}`.trim();
}

async function sendWhatsApp(to: string, params: string[]) {
  const res = await fetch(`https://graph.facebook.com/v21.0/${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", to, type: "template",
      template: {
        name: env("WHATSAPP_TEMPLATE", "dt_reminder"), language: { code: env("WHATSAPP_LANG", "ms") },
        components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text: text.replace(/\s+/g, " ").slice(0, 300) })) }],
      },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp ${res.status}: ${await res.text()}`);
}

Deno.serve(async (req) => {
  if (!env("CRON_SECRET") || req.headers.get("x-cron-secret") !== env("CRON_SECRET")) return new Response("Forbidden", { status: 403 });
  if (!env("WHATSAPP_TOKEN") || !env("WHATSAPP_PHONE_NUMBER_ID")) return Response.json({ error: "WhatsApp secrets are not configured" }, { status: 500 });

  const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const { data, error } = await sb.from("team_reminders").select("id, reminder_type, payload");
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const now = Date.now(); let sent = 0; const failures: string[] = [];
  for (const row of data || []) {
    const it: Item = { ...(row.payload || {}), id: row.id, type: row.reminder_type };
    const done: string[] = it.sent || [];
    const due = triggers(it).filter((t) => t.at.getTime() <= now && t.at.getTime() > now - 6 * 36e5 && !done.includes(t.key));
    if (!due.length) continue;
    for (const t of due) {
      for (const r of recipients(it).filter((x: { phone: string }) => x.phone)) {
        try { await sendWhatsApp(r.phone, [r.name, it.type, it.title || "-", details(it)]); sent++; }
        catch (e) { failures.push(`${row.id}/${t.key}/${r.phone}: ${(e as Error).message}`); }
      }
      done.push(t.key);
    }
    await sb.from("team_reminders").update({ payload: { ...(row.payload || {}), sent: done } }).eq("id", row.id);
  }
  return Response.json({ ok: true, sent, failures });
});
