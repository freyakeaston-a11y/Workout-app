import { after } from "next/server";
import { PageHeader } from "@/components/page-header";
import { ActivityForm } from "@/components/activity-form";
import { requireUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { startsPrivate } from "@/lib/autopost";
import { syncHealth } from "@/lib/athletedata";
import { viewerClock } from "@/lib/time";
import { kindOf } from "@/lib/activities";

export const dynamic = "force-dynamic";

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  const [{ supabase, user }, { startOfDay }] = await Promise.all([requireUser(), viewerClock()]);
  const [{ data: device }, { data: integ }, quiet] = await Promise.all([
    supabase.from("device_workouts").select("*").eq("user_id", user.id).gte("started_at", new Date(startOfDay.getTime() - 24 * 3600000).toISOString()).order("started_at", { ascending: false }),
    createAdminClient().from("integrations").select("last_synced_at, state").eq("user_id", user.id).eq("provider", "athletedata").maybeSingle(),
    startsPrivate(supabase, user.id, "activity"),
  ]);
  const connected = !!(integ?.state as { tokens?: unknown } | null)?.tokens;
  if (connected && (!integ?.last_synced_at || Date.now() - new Date(integ.last_synced_at).getTime() > 30 * 60000)) {
    after(() => syncHealth(user.id, 2).then(() => undefined).catch(() => undefined));
  }
  return (
    <div>
      <PageHeader title={`Log ${kindOf(kind ?? "other").label.toLowerCase()}`} back="/log" />
      <ActivityForm initialKind={kind ?? "other"} device={device ?? []} connected={connected} defaultPrivate={quiet} />
    </div>
  );
}
