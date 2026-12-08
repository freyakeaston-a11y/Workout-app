import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncHealth } from "@/lib/athletedata";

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
  return NextResponse.json({ synced: Object.keys(results).length });
}
