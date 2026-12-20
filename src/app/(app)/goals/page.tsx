import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { featureOn } from "@/lib/features";
import { SideMenu } from "@/components/side-menu";
import { GoalsBoard } from "@/components/goals-board";
import { FeatureOff } from "@/components/feature-off";

export const dynamic = "force-dynamic";

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  const sp = await searchParams;
  const [{ supabase, user }, { todayKey }] = await Promise.all([requireUser(), viewerClock()]);
  const thisYear = Number(todayKey.slice(0, 4));
  const month = Number(todayKey.slice(5, 7));
  // In December, planning is usually for next year.
  const year = Number(sp.y) >= 2020 && Number(sp.y) <= 2100 ? Number(sp.y) : month === 12 ? thisYear + 1 : thisYear;
  const [{ data: p }, { data: goals }] = await Promise.all([
    supabase.from("profiles").select("features").eq("id", user.id).single(),
    supabase.from("goals").select("id, title, status, quarter, month, parent_id").eq("user_id", user.id).eq("year", year).order("position").order("created_at"),
  ]);
  return (
    <div>
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-bg/85 px-4 pt-3 pb-3 backdrop-blur-xl">
        <SideMenu />
        <h1 className="font-display flex-1 text-[26px] font-bold">Goals</h1>
        <div className="flex rounded-lg border border-line p-0.5 text-[12px] font-semibold">
          {[thisYear, thisYear + 1].map((y) => (
            <Link key={y} href={`/goals?y=${y}`} className={`rounded-md px-2.5 py-1 ${y === year ? "bg-ink text-bg" : "text-mute"}`}>{y}</Link>
          ))}
        </div>
      </header>
      <div className="px-4 pb-8">
        {!featureOn(p?.features, "goals") && <FeatureOff feature="goals" text="Goals are off, so they won't show on Me. Turn them on to see this month's goals at the top." />}
        <GoalsBoard year={year} goals={(goals ?? []) as never} currentQuarter={year === thisYear ? Math.ceil(month / 3) : null} currentMonth={year === thisYear ? month : null} />
      </div>
    </div>
  );
}
