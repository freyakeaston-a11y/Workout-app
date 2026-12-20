import Link from "next/link";
import { ChevronLeft, ChevronRight, Utensils } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays, dayRange } from "@/lib/macros";
import { loadScores } from "@/lib/scores";
import { featureOn } from "@/lib/features";
import { PageHeader } from "@/components/page-header";
import { ScoreRow } from "@/components/score-row";
import { WaterTracker } from "@/components/water-tracker";
import { DailyInputs, FeelingsCard } from "@/components/daily-inputs";
import { CheckinCard } from "@/components/checkin-card";
import { FunPicker } from "@/components/fun-picker";
import { IssueLogger } from "@/components/issue-logger";

export const dynamic = "force-dynamic";
const label = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Fill in or fix any past day: water, check-in or fun, and health issues. */
export default async function DayPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const sp = await searchParams;
  const [{ supabase, user }, { todayKey, offset }] = await Promise.all([requireUser(), viewerClock()]);
  const day = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) && sp.d <= todayKey ? sp.d : addDays(todayKey, -1);
  const { start, end } = dayRange(day, offset);
  const [{ data: p }, [s], { data: water }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    loadScores(supabase, user.id, day, 1, offset),
    supabase.from("water_logs").select("id, ml").eq("user_id", user.id).gte("at", start.toISOString()).lt("at", end.toISOString()).order("at"),
  ]);
  const checkinOn = featureOn(p?.features, "checkin");
  const isToday = day === todayKey;
  // Glasses added to a past day count at midday that day.
  const at = isToday ? undefined : new Date(start.getTime() + 12 * 3600000).toISOString();
  return (
    <div>
      <PageHeader title={isToday ? "Today" : day === addDays(todayKey, -1) ? "Yesterday" : "Past day"} back="/me" />
      <div className="space-y-4 px-4 pb-8">
        <div className="flex items-center gap-2">
          <Link href={`/me/day?d=${addDays(day, -1)}`} aria-label="Day before" className="flex h-10 w-10 items-center justify-center bg-raised"><ChevronLeft size={18} /></Link>
          <div className="flex-1 text-center text-[15px] font-semibold">{label(day)}</div>
          {isToday ? <span className="h-10 w-10" /> : (
            <Link href={`/me/day?d=${addDays(day, 1)}`} aria-label="Day after" className="flex h-10 w-10 items-center justify-center bg-raised"><ChevronRight size={18} /></Link>
          )}
        </div>
        {s && <ScoreRow label="Scores" s={s} />}
        <WaterTracker key={day} logs={water ?? []} goal={Number(p?.water_goal_ml) || 2000} glasses={(p?.glass_sizes as number[] | null) ?? [250, 500]} at={at} />
        {s && <DailyInputs key={`d${day}`} day={day} steps={s.detail.steps} stepsFrom={s.detail.steps_from} values={s.detail.inputs} />}
        {s && <FeelingsCard key={`fe${day}`} day={day} values={s.detail.feelings} title="How you felt" />}
        {checkinOn ? (
          <CheckinCard
            key={`c${day}`}
            day={day}
            title={isToday ? "Check in for today" : "Check-in for this day"}
            initial={{ fun: s?.detail.fun ?? null, energy: s?.checkin?.energy ?? null, anxiety: s?.checkin?.anxiety ?? null, inputs: s?.checkin?.inputs ?? [], outputs: s?.checkin?.outputs ?? [], done: false }}
            inputOptions={(p?.input_options as string[] | null) ?? []}
            outputOptions={(p?.output_options as string[] | null) ?? []}
          />
        ) : (
          <FunPicker key={`f${day}`} day={day} value={s?.detail.fun ?? null} label="How was this day?" />
        )}
        <IssueLogger key={`i${day}`} day={day} today={todayKey} issues={s?.issues ?? []} note={s?.issue_note ?? null} paused={s?.paused ?? false} />
        <Link href={`/food?day=${day}`} className="card flex items-center gap-3 p-4">
          <Utensils size={18} className="text-meal" />
          <span className="flex-1 text-[15px] font-semibold">Meals and macros for this day</span>
          <ChevronRight size={18} className="text-mute" />
        </Link>
      </div>
    </div>
  );
}
