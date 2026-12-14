import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { targetsOf } from "@/lib/macros";
import { PageHeader } from "@/components/page-header";
import { TargetsForm } from "@/components/targets-form";
import { HydrationForm } from "@/components/hydration-form";

export const dynamic = "force-dynamic";

export default async function TargetsPage() {
  const { supabase, user } = await requireUser();
  const { data: p } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  return (
    <div>
      <PageHeader title="Targets" back="/me" />
      <div className="space-y-8 px-4 pb-8">
        <section className="space-y-2.5">
          <h2 className="font-display text-[18px] font-bold">Macros per day</h2>
          <TargetsForm targets={targetsOf(p)} />
          <Link href="/food" className="flex items-center justify-between px-1 text-[14px] font-semibold">
            Open today&apos;s food <ChevronRight size={18} className="text-mute" />
          </Link>
        </section>
        <section className="space-y-2.5">
          <h2 className="font-display text-[18px] font-bold">Water</h2>
          <HydrationForm goal={Number(p?.water_goal_ml) || 2000} glasses={(p?.glass_sizes as number[] | null) ?? [250, 500]} />
        </section>
        <section className="space-y-2 text-[13px] text-mute">
          <h2 className="font-display text-[18px] font-bold text-ink">How scores work</h2>
          <p><b className="text-ink">Activity</b>: workouts, runs, swims and other activities add load through the day (time × effort, from heart rate when your device has it). With a ring or watch, steps count too (8,000 is full marks for that part); without one, the score is just your sessions, where 45 minutes at a moderate effort is 100.</p>
          <p><b className="text-ink">Macros</b>: how close the day is to each target you&apos;ve set.</p>
          <p><b className="text-ink">Sleep</b>: your Oura sleep score. Other devices get a score on the same scale from time asleep, efficiency and deep sleep.</p>
          <p><b className="text-ink">Hydration</b>: water drunk against your goal.</p>
          <p><b className="text-ink">Fun</b>: your 1 to 5 at the end of the day, × 20.</p>
          <p>Log a migraine, cold or jet lag on the Me page and you can pause that day&apos;s scores.</p>
        </section>
      </div>
    </div>
  );
}
