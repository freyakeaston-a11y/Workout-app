import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { featureOn } from "@/lib/features";
import { SideMenu } from "@/components/side-menu";
import { RemindersList } from "@/components/reminders-list";
import { FeatureOff } from "@/components/feature-off";

export const dynamic = "force-dynamic";

export default async function RemindersPage() {
  const [{ supabase, user }, { todayKey }] = await Promise.all([requireUser(), viewerClock()]);
  const [{ data: p }, { data: items }] = await Promise.all([
    supabase.from("profiles").select("features").eq("id", user.id).single(),
    supabase.from("life_reminders").select("*").eq("user_id", user.id).order("next_due"),
  ]);
  return (
    <div>
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-bg/85 px-4 pt-3 pb-3 backdrop-blur-xl">
        <SideMenu />
        <h1 className="font-display flex-1 text-[26px] font-bold">Life reminders</h1>
      </header>
      <div className="px-4 pb-8">
        {!featureOn(p?.features, "reminders") && <FeatureOff feature="reminders" text="Life reminders are off, so nothing will show on Me or notify you." />}
        <RemindersList items={(items ?? []) as never} today={todayKey} />
      </div>
    </div>
  );
}
