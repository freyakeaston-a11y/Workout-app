"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { CAL_DEFAULTS, EVENT_KINDS, type CalLink } from "@/lib/calendar-core";
import { normaliseUrl, syncCalendar } from "@/lib/calendar";

function refresh() {
  revalidatePath("/plan");
  revalidatePath("/me");
  revalidatePath("/calendar");
  revalidatePath("/calendar/settings");
}

async function ensureConfig() {
  const { supabase, user } = await requireUser();
  await supabase.from("calendar_config").upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
  return { supabase, user };
}

export async function saveCalendarLinks(links: CalLink[]) {
  const clean: CalLink[] = [];
  for (const l of links.slice(0, 8)) {
    if (!l.url.trim()) continue;
    const url = normaliseUrl(l.url);
    if (!url) return { error: `"${l.url.slice(0, 60)}" isn't a calendar link. It should start with webcal:// or https://` };
    const kind = l.kind === "auto" || EVENT_KINDS.some((k) => k.key === l.kind) ? l.kind : "auto";
    clean.push({ url, label: l.label.trim().slice(0, 40), kind });
  }
  const { supabase, user } = await ensureConfig();
  const { error } = await supabase.from("calendar_config").update({ links: clean, updated_at: new Date().toISOString() }).eq("user_id", user.id);
  if (error) return { error: error.message };
  const { offset } = await viewerClock();
  const syncError = clean.length ? await syncCalendar(user.id, offset) : null;
  if (!clean.length) await supabase.from("calendar_events").delete().eq("user_id", user.id);
  refresh();
  return syncError ? { error: syncError } : { ok: true };
}

export async function saveCalendarSettings(raw: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, def] of Object.entries(CAL_DEFAULTS)) {
    const v = raw[k];
    if (v == null || v === "") continue;
    if (typeof def === "number") {
      const n = Number(v);
      if (Number.isFinite(n) && n !== def) out[k] = Math.max(0, Math.min(1000, Math.round(n)));
    } else if (typeof def === "string") {
      if (typeof v === "string" && /^\d{2}:\d{2}$/.test(v) && v !== def) out[k] = v;
    } else if (Array.isArray(v)) {
      const words = [...new Set(v.map((x) => String(x).trim().toLowerCase()).filter(Boolean))].slice(0, 60);
      if (words.join("|") !== (def as string[]).join("|")) out[k] = words;
    }
  }
  const { supabase, user } = await ensureConfig();
  const { error } = await supabase.from("calendar_config").update({ settings: out, updated_at: new Date().toISOString() }).eq("user_id", user.id);
  if (error) return { error: error.message };
  // Keywords change how events are sorted, so read the calendars again.
  const { offset } = await viewerClock();
  await syncCalendar(user.id, offset).catch(() => null);
  refresh();
  return { ok: true };
}

export async function resetCalendarToken() {
  const { supabase, user } = await ensureConfig();
  const { error } = await supabase.from("calendar_config").update({ token: crypto.randomUUID() }).eq("user_id", user.id);
  refresh();
  return error ? { error: error.message } : { ok: true };
}

export async function syncCalendarNow() {
  const { user } = await requireUser();
  const { offset } = await viewerClock();
  const error = await syncCalendar(user.id, offset);
  refresh();
  return error ? { error } : { ok: true };
}

/** Keep a suggested slot (it stays even if you're feeling good) or dismiss it (it won't come back). null clears. */
export async function markSlot(startAt: string, status: "kept" | "dismissed" | null) {
  const at = new Date(startAt);
  if (Number.isNaN(at.getTime())) return { error: "Bad time" };
  const { supabase, user } = await requireUser();
  const { error } = status
    ? await supabase.from("self_slots").upsert({ user_id: user.id, start_at: at.toISOString(), status })
    : await supabase.from("self_slots").delete().eq("user_id", user.id).eq("start_at", at.toISOString());
  refresh();
  return error ? { error: error.message } : { ok: true };
}
