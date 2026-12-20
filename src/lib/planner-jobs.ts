import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notify";
import { addDays, dayKeyOf } from "@/lib/macros";
import { featureOn } from "@/lib/features";

/**
 * Background nudges for the optional features. Only features the person switched on send anything:
 * life reminders entering their window, a missed check-in for yesterday, and new insights.
 */
export async function plannerJobs(userId: string, offset: number) {
  const admin = createAdminClient();
  const { data: p } = await admin.from("profiles").select("features, input_options, output_options, insights_seen").eq("id", userId).maybeSingle();
  if (!p) return;
  const today = dayKeyOf(new Date(), offset);
  const hour = new Date(Date.now() - offset * 60000).getUTCHours();

  if (featureOn(p.features, "calendar")) {
    const { syncIfStale } = await import("@/lib/calendar");
    await syncIfStale(userId, offset, 60).catch(() => null);
  }

  if (featureOn(p.features, "reminders")) {
    const { data: rs } = await admin.from("life_reminders").select("*").eq("user_id", userId).is("last_notified", null);
    for (const r of rs ?? []) {
      if (addDays(r.next_due, -r.lead_days) > today) continue;
      await admin.from("life_reminders").update({ last_notified: today }).eq("id", r.id);
      await notify({ userIds: [userId], actorId: null, kind: "reminder", body: `Reminder: ${r.title} (due ${new Date(r.next_due + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })})`, url: "/me", link: true });
    }
  }

  // After 9am: if yesterday has no check-in, one nudge per day (paused days don't count).
  if (featureOn(p.features, "checkin") && hour >= 9) {
    const yesterday = addDays(today, -1);
    const { data: log } = await admin.from("day_logs").select("checked_in_at, paused").eq("user_id", userId).eq("day", yesterday).maybeSingle();
    if (!log?.checked_in_at && !log?.paused) {
      const since = new Date(Date.now() - 20 * 3600000).toISOString();
      const { data: sent } = await admin.from("notifications").select("id").eq("user_id", userId).eq("kind", "checkin").gte("created_at", since).limit(1);
      if (!sent?.length) await notify({ userIds: [userId], actorId: null, kind: "checkin", body: "You missed yesterday's check-in. It takes 20 seconds.", url: "/me", link: true });
    }
  }

  if (featureOn(p.features, "stats") && featureOn(p.features, "checkin")) {
    const { loadScores } = await import("@/lib/scores");
    const { findInsights } = await import("@/lib/insights");
    const days = await loadScores(admin, userId, addDays(today, -119), 120, offset);
    const found = findInsights(days, (p.input_options as string[]) ?? [], (p.output_options as string[]) ?? []);
    const seen = new Set((p.insights_seen as string[]) ?? []);
    const fresh = found.filter((x) => !seen.has(x.key));
    if (fresh.length) {
      await admin.from("profiles").update({ insights_seen: [...seen, ...fresh.map((x) => x.key)].slice(-300) }).eq("id", userId);
      await notify({ userIds: [userId], actorId: null, kind: "insight", body: `New insight: ${fresh[0]!.text}${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ""}`, url: "/stats", link: true });
    }
  }
}
