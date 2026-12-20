import { type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadPlanner, syncIfStale } from "@/lib/calendar";
import { slotsToIcs } from "@/lib/calendar-core";
import { featureOn } from "@/lib/features";
import { appUrl } from "@/lib/athletedata";

export const dynamic = "force-dynamic";

/**
 * The "Time to self" calendar you subscribe to in Apple Calendar. The secret token in the link is the only key,
 * so the feed holds nothing but the slot times (no event titles from your own calendars).
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/i, "");
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new Response("Not found", { status: 404 });
  const admin = createAdminClient();
  const { data: cfg } = await admin.from("calendar_config").select("user_id, settings").eq("token", token).maybeSingle();
  if (!cfg) return new Response("Not found", { status: 404 });
  const { data: p } = await admin.from("profiles").select("tz_offset, features").eq("id", cfg.user_id).maybeSingle();
  const offset = p?.tz_offset ?? 0;
  let slots: Parameters<typeof slotsToIcs>[0] = [];
  if (featureOn(p?.features, "calendar")) {
    await syncIfStale(cfg.user_id, offset, 180);
    slots = (await loadPlanner(admin, cfg.user_id, offset, cfg.settings)).slots;
  }
  return new Response(slotsToIcs(slots, appUrl()), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900", "Content-Disposition": 'inline; filename="time-to-self.ics"' },
  });
}
