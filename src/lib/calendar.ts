import "server-only";
import ical, { type VEvent } from "node-ical";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDay, calSettings, classify, feelingOf, planSlots, type CalEvent, type CalLink, type CalSettings } from "@/lib/calendar-core";

const textOf = (v: unknown): string => (typeof v === "string" ? v : v && typeof v === "object" && "val" in v ? String((v as { val: unknown }).val) : "");

/** iCloud shares calendars as webcal:// links; they're plain https underneath. */
export function normaliseUrl(raw: string) {
  const url = raw.trim().replace(/^webcals?:\/\//i, "https://");
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Reads one calendar link and returns the events from yesterday to `weeks` weeks ahead. */
export async function readCalendar(link: CalLink, s: CalSettings, weeks: number, offset: number): Promise<CalEvent[]> {
  const url = normaliseUrl(link.url);
  if (!url) throw new Error("That link doesn't look right");
  const res = await fetch(url, { headers: { Accept: "text/calendar" }, signal: AbortSignal.timeout(12000), cache: "no-store" });
  if (!res.ok) throw new Error(`The calendar answered ${res.status}`);
  const text = await res.text();
  if (!text.includes("BEGIN:VCALENDAR")) throw new Error("That link isn't a calendar");
  const data = await ical.async.parseICS(text);
  const from = new Date(Date.now() - 2 * 86400000);
  const to = new Date(Date.now() + (weeks * 7 + 8) * 86400000);
  const out: CalEvent[] = [];
  for (const c of Object.values(data)) {
    if (!c || c.type !== "VEVENT") continue;
    const ev = c as VEvent;
    if (ev.status === "CANCELLED" || !ev.start) continue;
    let instances: { start: Date; end: Date; isFullDay: boolean; title: string }[] = [];
    try {
      instances = ical.expandRecurringEvent(ev, { from, to, expandOngoing: true }).map((i) => ({ start: i.start, end: i.end, isFullDay: i.isFullDay, title: textOf(i.event.summary ?? ev.summary) }));
    } catch {
      continue;
    }
    for (const i of instances) {
      const title = i.title.trim().slice(0, 200);
      const kind = classify(title, link.kind, s);
      if (i.isFullDay) {
        const startDay = localDate(i.start);
        const endDay = i.end && localDate(i.end) > startDay ? localDate(i.end) : addDay(startDay, 1);
        out.push({ title, kind, all_day: true, start_day: startDay, end_day: endDay, start_at: new Date(Date.parse(startDay + "T00:00:00Z") + offset * 60000).toISOString(), end_at: new Date(Date.parse(endDay + "T00:00:00Z") + offset * 60000).toISOString() });
      } else {
        const end = i.end && i.end.getTime() > i.start.getTime() ? i.end : new Date(i.start.getTime() + 3600000);
        out.push({ title, kind, all_day: false, start_day: null, end_day: null, start_at: i.start.toISOString(), end_at: end.toISOString() });
      }
    }
  }
  return out;
}

/** Re-reads every linked calendar and replaces the stored events. Returns an error message for the person, or null. */
export async function syncCalendar(userId: string, offset: number): Promise<string | null> {
  const admin = createAdminClient();
  const { data: cfg } = await admin.from("calendar_config").select("*").eq("user_id", userId).maybeSingle();
  if (!cfg) return "No calendar linked yet";
  const s = calSettings(cfg.settings);
  const links = ((cfg.links as CalLink[] | null) ?? []).filter((l) => l?.url);
  const events: (CalEvent & { source: number })[] = [];
  const errors: string[] = [];
  const failed: number[] = [];
  await Promise.all(
    links.map(async (l, idx) => {
      try {
        for (const e of await readCalendar(l, s, s.weeks_ahead, offset)) events.push({ ...e, source: idx });
      } catch (e) {
        failed.push(idx);
        errors.push(`${l.label || "Calendar " + (idx + 1)}: ${e instanceof Error ? e.message : "couldn't read it"}`);
      }
    }),
  );
  // Keep the old events for a calendar that failed this time, so one hiccup doesn't empty your week.
  let del = admin.from("calendar_events").delete().eq("user_id", userId);
  if (failed.length) del = del.not("source", "in", `(${failed.join(",")})`);
  await del;
  for (let i = 0; i < events.length; i += 500) {
    await admin.from("calendar_events").insert(events.slice(i, i + 500).map((e) => ({ ...e, user_id: userId })));
  }
  const error = errors.length ? errors.join("; ") : null;
  await admin.from("calendar_config").update({ synced_at: new Date().toISOString(), error }).eq("user_id", userId);
  return error;
}

/** Sync if the last one is older than `maxAgeMin`. */
export async function syncIfStale(userId: string, offset: number, maxAgeMin = 60) {
  const admin = createAdminClient();
  const { data: cfg } = await admin.from("calendar_config").select("synced_at, links").eq("user_id", userId).maybeSingle();
  if (!cfg || !((cfg.links as unknown[]) ?? []).length) return;
  if (cfg.synced_at && Date.now() - Date.parse(cfg.synced_at) < maxAgeMin * 60000) return;
  await syncCalendar(userId, offset).catch(() => null);
}

/** Events, feeling and slots for one person. Works with their own client or the admin client. */
/** recent: the last 3 days of scores, if the caller already has them (saves a round of queries). */
export async function loadPlanner(client: SupabaseClient, userId: string, offset: number, settingsRaw?: unknown, recentScores?: Awaited<ReturnType<typeof import("@/lib/scores").loadScores>>) {
  const now = new Date();
  const { loadScores } = await import("@/lib/scores");
  const today = new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10);
  const s = calSettings(settingsRaw);
  const [{ data: evs }, { data: marks }, recent] = await Promise.all([
    client.from("calendar_events").select("title, kind, all_day, start_at, end_at, start_day, end_day").eq("user_id", userId).gte("end_at", new Date(now.getTime() - 2 * 86400000).toISOString()).order("start_at"),
    client.from("self_slots").select("start_at, status").eq("user_id", userId).gte("start_at", new Date(now.getTime() - 86400000).toISOString()),
    recentScores ?? loadScores(client, userId, addDay(today, -2), 3, offset),
  ]);
  const readiness = [...recent].reverse().find((d) => d.detail.readiness != null)?.detail.readiness ?? null;
  const energies = recent.map((d) => d.checkin?.energy).filter((x): x is number => x != null);
  const energy = energies.length ? energies.reduce((a, b) => a + b, 0) / energies.length : null;
  const mode = recent[recent.length - 1]?.mode ?? null;
  const { feeling, why } = feelingOf(readiness, energy, mode, s);
  const events = (evs ?? []) as CalEvent[];
  const slots = planSlots({
    events,
    now,
    offset,
    feeling,
    settings: s,
    kept: (marks ?? []).filter((m) => m.status === "kept").map((m) => m.start_at),
    dismissed: (marks ?? []).filter((m) => m.status === "dismissed").map((m) => m.start_at),
  });
  return { events, slots, feeling, why, settings: s, today };
}
