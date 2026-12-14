import Link from "next/link";
import { CalendarPlus, ChevronRight, Dumbbell, Footprints, Moon, Settings, Sparkles, Target, Utensils } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { signPhotos } from "@/lib/photos";
import { addDays, MAIN_MEALS } from "@/lib/macros";
import { loadScores } from "@/lib/scores";
import { viewerClock } from "@/lib/time";
import { hoursMinutes } from "@/lib/format";
import { Avatar } from "@/components/avatar";
import { ScoreRow } from "@/components/score-row";
import { WaterTracker } from "@/components/water-tracker";
import { FunPicker } from "@/components/fun-picker";
import { IssueLogger } from "@/components/issue-logger";
import { TYPE_STYLE } from "@/components/activity-card";

export const dynamic = "force-dynamic";

const SLOT_LABEL: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };
const clock = (iso: string, offset: number) => new Date(new Date(iso).getTime() - offset * 60000).toISOString().slice(11, 16);

export default async function MePage() {
  const [{ supabase, user }, { todayKey, weekday, offset, startOfDay }] = await Promise.all([requireUser(), viewerClock()]);
  const yesterday = addDays(todayKey, -1);
  const [{ data: p }, scores, { data: plans }, { data: done }, { data: water }] = await Promise.all([
    supabase.from("profiles").select("display_name, avatar_path, glass_sizes, water_goal_ml").eq("id", user.id).single(),
    loadScores(supabase, user.id, yesterday, 2, offset),
    supabase.from("schedule_items").select("kind, label, day, template_id, workout_templates(name)").eq("user_id", user.id).eq("weekday", weekday).or(`day.is.null,day.eq.${todayKey}`),
    supabase.from("activities").select("id, type, title, performed_at").eq("user_id", user.id).in("type", ["workout", "run", "swim", "activity"]).gte("performed_at", startOfDay.toISOString()).order("performed_at"),
    supabase.from("water_logs").select("id, ml").eq("user_id", user.id).gte("at", startOfDay.toISOString()).order("at"),
  ]);
  const [yest, today] = scores as [(typeof scores)[0], (typeof scores)[0]];
  const avatar = p?.avatar_path ? ((await signPhotos([p.avatar_path])).get(p.avatar_path) ?? null) : null;
  const hour = new Date(Date.now() - offset * 60000).getUTCHours();
  const first = (p?.display_name ?? "").split(" ")[0];
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const plannedWorkouts = (plans ?? []).filter((s) => s.kind !== "rest");
  const rest = (plans ?? []).some((s) => s.kind === "rest");
  const meals = today.macros.meals;
  const missingMeals = MAIN_MEALS.filter((s) => !meals.some((m) => m.slot === s) && !today.macros.skipped.includes(s));
  const now = Date.now();

  return (
    <div>
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-bg/85 px-4 pt-3 pb-3 backdrop-blur-xl">
        <Avatar name={p?.display_name ?? ""} url={avatar} seed={user.id} size={40} />
        <div className="min-w-0 flex-1">
          <div className="text-[12px] text-mute">{greeting}</div>
          <h1 className="font-display truncate text-[22px] leading-tight font-bold">{first || "You"}</h1>
        </div>
        <Link href="/me/settings" aria-label="Settings" className="flex h-11 w-11 items-center justify-center rounded-full bg-raised">
          <Settings size={20} />
        </Link>
      </header>

      <div className="space-y-4 px-4 pb-8">
        <ScoreRow label="Yesterday" s={yest} />
        <ScoreRow label="Today" s={today} />

        <Link href="/health" className="card flex items-center gap-4 p-4">
          <div className="grid flex-1 grid-cols-4 gap-2">
            <div>
              <div className="flex items-center gap-1 text-[11px] text-mute"><Moon size={12} className="text-accent" /> Sleep</div>
              <div className="tabular text-[16px] font-bold">{today.detail.sleep_minutes ? hoursMinutes(today.detail.sleep_minutes) : "–"}</div>
            </div>
            <div>
              <div className="text-[11px] text-mute">Sleep score</div>
              <div className="tabular text-[16px] font-bold">{today.detail.sleep_score ?? today.scores.sleep ?? "–"}</div>
            </div>
            <div>
              <div className="text-[11px] text-mute">Readiness</div>
              <div className="tabular text-[16px] font-bold">{today.detail.readiness ?? "–"}</div>
            </div>
            <div>
              <div className="flex items-center gap-1 text-[11px] text-mute"><Footprints size={12} className="text-run" /> Steps</div>
              <div className="tabular text-[16px] font-bold">{today.detail.steps != null ? today.detail.steps.toLocaleString() : "–"}</div>
            </div>
          </div>
          <ChevronRight size={20} className="text-mute" />
        </Link>

        <section className="card p-4">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-[15px] font-bold">Today&apos;s plan</h2>
            <Link href="/schedule" className="text-[13px] font-semibold text-accent">Week</Link>
          </div>
          <ul className="space-y-2">
            {(done ?? []).map((a) => {
              const st = TYPE_STYLE[a.type as keyof typeof TYPE_STYLE];
              const Icon = st.icon;
              return (
                <li key={a.id}>
                  <Link href={`/activity/${a.id}`} className="flex items-center gap-3 text-[14px]">
                    <Icon size={16} style={{ color: st.color }} />
                    <span className="flex-1 truncate font-semibold">{a.title}</span>
                    <span className="text-[12px] font-semibold text-accent">Done</span>
                  </Link>
                </li>
              );
            })}
            {plannedWorkouts
              .filter((s) => !(done ?? []).some((a) => a.title.toLowerCase() === ((s.workout_templates as unknown as { name: string } | null)?.name ?? s.label ?? "").toLowerCase()))
              .map((s, i) => {
                const name = (s.workout_templates as unknown as { name: string } | null)?.name ?? s.label ?? s.kind;
                return (
                  <li key={i}>
                    <Link href={s.template_id ? `/log/workout?template=${s.template_id}` : "/log"} className="flex items-center gap-3 text-[14px]">
                      <Dumbbell size={16} className="text-mute" />
                      <span className="flex-1 truncate font-semibold capitalize">{name}</span>
                      <span className="text-[12px] text-mute">Planned · start</span>
                    </Link>
                  </li>
                );
              })}
            {!plannedWorkouts.length && !(done ?? []).length && (
              <li className="text-[14px] text-mute">{rest ? "Rest day." : "No workout planned."}</li>
            )}
            <li className="border-t border-line pt-2" />
            {meals.map((m) => (
              <li key={m.id}>
                <Link href={`/activity/${m.id}`} className="flex items-center gap-3 text-[14px]">
                  <Utensils size={16} className="text-meal" />
                  <span className="w-[72px] shrink-0 text-[12px] text-mute">{SLOT_LABEL[m.slot]}</span>
                  <span className="flex-1 truncate font-semibold">{m.title}</span>
                  <span className="tabular text-[12px] text-mute">{new Date(m.performed_at).getTime() > now ? `Planned ${clock(m.performed_at, offset)}` : `${m.kcal} kcal`}</span>
                </Link>
              </li>
            ))}
            {missingMeals.length > 0 && (
              <li>
                <Link href="/food" className="flex items-center gap-3 rounded-lg bg-meal/10 px-3 py-2.5 text-[14px]">
                  <CalendarPlus size={16} className="text-meal" />
                  <span className="flex-1">Plan {missingMeals.map((s) => SLOT_LABEL[s]!.toLowerCase()).join(", ")}</span>
                  <ChevronRight size={16} className="text-mute" />
                </Link>
              </li>
            )}
          </ul>
          {!plannedWorkouts.length && !(done ?? []).length && !rest && (
            <Link href="/schedule" className="mt-3 flex items-center gap-2 text-[13px] font-semibold text-accent"><Sparkles size={14} /> Plan your week</Link>
          )}
        </section>

        <WaterTracker logs={water ?? []} goal={Number(p?.water_goal_ml) || 2000} glasses={((p?.glass_sizes as number[] | null) ?? [250, 500])} />

        {hour < 12 && yest.detail.fun == null && !yest.paused ? (
          <FunPicker day={yesterday} value={null} label="How was yesterday?" />
        ) : (
          <FunPicker day={todayKey} value={today.detail.fun} label={hour >= 17 ? "How was today?" : "How's today going?"} />
        )}

        <IssueLogger day={todayKey} today={todayKey} issues={today.issues} note={today.issue_note} paused={today.paused} />

        <div className="grid grid-cols-2 gap-3 pt-2">
          <Link href="/me/saved" className="card flex flex-col gap-2 p-4 active:scale-[0.98]">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/15 text-accent"><Dumbbell size={20} /></span>
            <span className="text-[15px] leading-tight font-bold">Saved Workouts and Meals</span>
          </Link>
          <Link href="/me/targets" className="card flex flex-col gap-2 p-4 active:scale-[0.98]">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-meal/15 text-meal"><Target size={20} /></span>
            <span className="text-[15px] leading-tight font-bold">Targets</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
