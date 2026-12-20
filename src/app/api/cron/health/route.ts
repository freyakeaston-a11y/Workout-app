import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncHealth } from "@/lib/athletedata";
import { maybePostLastWeek } from "@/lib/macros";
import { plannerJobs } from "@/lib/planner-jobs";

export const maxDuration = 300;

/** Runs every morning (see vercel.json) and refreshes everyone's sleep and steps. */
export async function GET(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { data } = await createAdminClient().from("integrations").select("user_id").eq("provider", "athletedata");
  const results: Record<string, unknown> = {};
  for (const row of data ?? []) {
    results[row.user_id] = await syncHealth(row.user_id, 3).catch((e: Error) => ({ error: e.message }));
  }
  // Weekly macro summaries for anyone with targets (the app also posts them when people open it).
  const { data: people } = await createAdminClient()
    .from("profiles")
    .select("id, tz_offset")
    .or("target_kcal.not.is.null,target_protein_g.not.is.null,target_carbs_g.not.is.null,target_fat_g.not.is.null");
  let weeks = 0;
  for (const p of people ?? []) if (await maybePostLastWeek(p.id, p.tz_offset ?? 0).catch(() => null)) weeks++;
  // Reminders, missed check-ins and new insights for people who turned those features on.
  const { data: planners } = await createAdminClient().from("profiles").select("id, tz_offset, features").neq("features", "{}");
  for (const p of planners ?? []) await plannerJobs(p.id, p.tz_offset ?? 0).catch(() => null);
  return NextResponse.json({ synced: Object.keys(results).length, weeks, planners: planners?.length ?? 0 });
}
