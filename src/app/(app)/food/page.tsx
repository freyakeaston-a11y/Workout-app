import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { FoodDay } from "@/components/food-day";
import { addDays, hasTargets, loadDay, loadWeek, mondayOf } from "@/lib/macros";
import { viewerClock } from "@/lib/time";

export const dynamic = "force-dynamic";

function label(day: string, today: string) {
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  if (day === addDays(today, 1)) return "Tomorrow";
  return new Date(day + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export default async function FoodPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const sp = await searchParams;
  const [{ supabase, user }, { offset, todayKey }] = await Promise.all([requireUser(), viewerClock()]);
  const maxDay = addDays(todayKey, 14);
  const day = sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) && sp.day <= maxDay ? sp.day : todayKey;
  const weekStart = mondayOf(day);
  const [view, week, { data: saved }] = await Promise.all([
    loadDay(supabase, user.id, day, offset),
    loadWeek(supabase, user.id, weekStart, offset),
    supabase.from("saved_meals").select("*").eq("user_id", user.id).is("archived_at", null).order("name"),
  ]);

  return (
    <div>
      <PageHeader title="Food" back="/log" />
      <div className="space-y-4 px-4 pb-8">
        <div className="flex items-center justify-between">
          <Link href={`/food?day=${addDays(day, -1)}`} aria-label="Previous day" className="flex h-10 w-10 items-center justify-center rounded-full bg-raised"><ChevronLeft size={20} /></Link>
          <span className="font-display text-[18px] font-bold">{label(day, todayKey)}</span>
          {day < maxDay ? (
            <Link href={`/food?day=${addDays(day, 1)}`} aria-label="Next day" className="flex h-10 w-10 items-center justify-center rounded-full bg-raised"><ChevronRight size={20} /></Link>
          ) : (
            <span className="h-10 w-10" />
          )}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {week.map((d, i) => {
            const future = d.day > maxDay;
            const cls = d.hit ? "bg-meal text-bg" : d.complete ? "bg-raised text-ink" : "bg-card text-mute";
            const inner = (
              <div className={`flex h-12 flex-col items-center justify-center rounded-lg border text-[12px] font-semibold ${d.day === day ? "border-ink" : "border-line"} ${cls} ${future ? "opacity-40" : ""} ${d.day > todayKey && !future ? "border-dashed" : ""}`}>
                <span>{"MTWTFSS"[i]}</span>
                <span className="tabular text-[11px] font-medium">{Number(d.day.slice(8))}</span>
              </div>
            );
            return future ? <div key={d.day}>{inner}</div> : <Link key={d.day} href={`/food?day=${d.day}`}>{inner}</Link>;
          })}
        </div>
        <p className="text-[12px] text-mute">{week.filter((d) => d.hit).length} of 7 days on target this week. Filled days hit every target within 10%.</p>

        {!hasTargets(view.targets) && (
          <Link href="/me#targets" className="card block p-4 text-[15px]">
            <span className="font-semibold">Set your macro targets</span>
            <span className="block text-[13px] text-mute">Add them on your profile to track each day against them.</span>
          </Link>
        )}

        {day > todayKey && <p className="rounded-lg border border-line px-3 py-2 text-[13px] text-mute">Planning ahead: meals you add here count for that day.</p>}
        <FoodDay view={view} saved={saved ?? []} />
      </div>
    </div>
  );
}
