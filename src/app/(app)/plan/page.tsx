import Link from "next/link";
import { ChevronLeft, ChevronRight, Dumbbell, Plus, Utensils } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays, dayKeyOf, dayRange, mondayOf } from "@/lib/macros";
import { featureOn } from "@/lib/features";
import { loadPlanner } from "@/lib/calendar";
import { eventDays, kindColor, localTime, type CalEvent, type Slot } from "@/lib/calendar-core";
import { suggestWorkouts } from "@/lib/workout-suggest";
import { PLAN_SLOTS, SLOT_NAME, type PlanSlot } from "@/lib/meals-core";
import { PageHeader } from "@/components/page-header";
import { SlotRow } from "@/components/calendar-bits";
import { AddWorkoutButton, SuggestActions, SuggestionCard, type SuggestionView } from "@/components/meals-bits";
import { WeekModePicker } from "@/components/week-mode-picker";

export const dynamic = "force-dynamic";
const longDay = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const shortDay = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" });

/** Day plan: today (or any day) in detail, then the week with meals and workouts suggested from your calendar. */
export default async function PlanPage({ searchParams }: { searchParams: Promise<{ d?: string; w?: string }> }) {
  const sp = await searchParams;
  const [{ supabase, user }, { todayKey, offset }] = await Promise.all([requireUser(), viewerClock()]);
  const day = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : todayKey;
  const thisMonday = mondayOf(todayKey);
  const weekStart = sp.w === "next" ? addDays(thisMonday, 7) : sp.w === "this" ? thisMonday : mondayOf(day);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const rangeFrom = [day, weekStart].sort()[0]!;
  const rangeTo = [day, weekDays[6]!].sort()[1]!;
  const from = dayRange(rangeFrom, offset).start.toISOString();
  const to = dayRange(rangeTo, offset).end.toISOString();

  const [{ data: p }, { data: plans }, { data: acts }, { data: sugg }, { data: templates }, { data: recent }, { data: modeRow }] = await Promise.all([
    supabase.from("profiles").select("features").eq("id", user.id).single(),
    supabase.from("schedule_items").select("id, weekday, day, kind, label, template_id, workout_templates(name)").eq("user_id", user.id).or(`day.is.null,and(day.gte.${rangeFrom},day.lte.${rangeTo})`),
    supabase.from("activities").select("id, type, title, performed_at, data").eq("user_id", user.id).in("type", ["workout", "run", "swim", "activity", "meal"]).gte("performed_at", from).lt("performed_at", to).order("performed_at"),
    supabase.from("meal_suggestions").select("*").eq("user_id", user.id).gte("day", rangeFrom).lte("day", rangeTo).neq("status", "dismissed"),
    supabase.from("workout_templates").select("id, name").eq("user_id", user.id).is("archived_at", null),
    supabase.from("activities").select("performed_at, data").eq("user_id", user.id).eq("type", "workout").gte("performed_at", new Date(Date.now() - 45 * 86400000).toISOString()),
    supabase.from("week_modes").select("*").eq("user_id", user.id).eq("week_start", weekStart).maybeSingle(),
  ]);
  const features = p?.features;
  const calendarOn = featureOn(features, "calendar");
  const mealsOn = featureOn(features, "meals");
  const planner = calendarOn ? await loadPlanner(supabase, user.id, offset, (await supabase.from("calendar_config").select("settings").eq("user_id", user.id).maybeSingle()).data?.settings).catch(() => null) : null;
  const events: CalEvent[] = planner?.events ?? [];
  const slots: Slot[] = planner?.slots ?? [];

  const wd = (d: string) => (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7;
  const plansOn = (d: string) => (plans ?? []).filter((s) => (s.day ? s.day === d : s.weekday === wd(d)));
  const nameOf = (s: { workout_templates: unknown; label: string | null; kind: string }) => (s.workout_templates as { name: string } | null)?.name ?? s.label ?? s.kind[0]!.toUpperCase() + s.kind.slice(1);
  const actsOn = (d: string) => (acts ?? []).filter((a) => dayKeyOf(a.performed_at, offset) === d);
  const mealsOn_ = (d: string, slot: PlanSlot) => actsOn(d).filter((a) => a.type === "meal" && (a.data as { meal?: string })?.meal === slot);
  const suggOn = (d: string, slot: PlanSlot) => ((sugg ?? []) as SuggestionView[]).find((s) => s.day === d && s.slot === slot && s.status === "suggested");
  const evOn = (d: string) => events.filter((e) => eventDays(e, offset).includes(d));

  const last = new Map<string, string>();
  for (const a of recent ?? []) {
    const id = (a.data as { template_id?: string })?.template_id;
    if (id && (last.get(id) ?? "") < a.performed_at) last.set(id, a.performed_at);
  }
  const busy = new Set(weekDays.filter((d) => plansOn(d).length > 0 || actsOn(d).some((a) => a.type !== "meal")));
  const skip = new Set<string>(modeRow?.mode === "under" ? weekDays : []);
  const workoutSugg = suggestWorkouts({ days: weekDays, today: todayKey, busy, events, offset, templates: (templates ?? []).map((t) => ({ id: t.id, name: t.name, last: last.get(t.id) ?? null })), skipDays: skip });
  const wsOn = (d: string) => workoutSugg.find((w) => w.day === d);

  const dayActs = actsOn(day).filter((a) => a.type !== "meal");
  const dayPlans = plansOn(day).filter((s) => !dayActs.some((a) => a.title.toLowerCase() === nameOf(s).toLowerCase()));
  const daySlots = slots.filter((s) => s.day === day);

  return (
    <div>
      <PageHeader title="Day plan" back="/me" />
      <div className="space-y-6 px-4 pb-8">
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Link href={`/plan?d=${addDays(day, -1)}`} aria-label="Day before" className="flex h-10 w-10 items-center justify-center border border-line bg-card"><ChevronLeft size={18} /></Link>
            <div className="flex-1 text-center">
              <div className="text-[11px] font-semibold tracking-[0.12em] text-mute uppercase">{day === todayKey ? "Today" : day < todayKey ? "Past day" : "Coming up"}</div>
              <div className="font-display text-[24px] leading-tight font-semibold">{longDay(day)}</div>
            </div>
            <Link href={`/plan?d=${addDays(day, 1)}`} aria-label="Day after" className="flex h-10 w-10 items-center justify-center border border-line bg-card"><ChevronRight size={18} /></Link>
          </div>

          {calendarOn && (
            <div className="card space-y-2 p-4">
              <h3 className="text-[11px] font-semibold tracking-[0.12em] text-mute uppercase">Calendar</h3>
              {evOn(day).length === 0 && daySlots.length === 0 && <p className="text-[14px] text-mute">Nothing in your calendar.</p>}
              {evOn(day).map((e, i) => (
                <div key={i} className="flex items-center gap-2.5 text-[14px]">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: kindColor(e.kind) }} />
                  <span className="flex-1 truncate">{e.title || "Busy"}</span>
                  <span className="tabular text-[12px] text-mute">{e.all_day ? "all day" : `${localTime(e.start_at, offset)}–${localTime(e.end_at, offset)}`}</span>
                </div>
              ))}
              {daySlots.map((s) => <SlotRow key={s.start} start={s.start} label="Time to self" time={`${localTime(s.start, offset)}–${localTime(s.end, offset)}`} urgent={s.urgent} kept={s.kept} why={s.why} />)}
            </div>
          )}

          <div className="card space-y-2.5 p-4">
            <h3 className="text-[11px] font-semibold tracking-[0.12em] text-mute uppercase">Workout</h3>
            {dayActs.map((a) => (
              <Link key={a.id} href={`/activity/${a.id}`} className="flex items-center gap-2.5 text-[14px]"><Dumbbell size={15} className="text-accent" /><span className="flex-1 font-semibold">{a.title}</span><span className="text-[12px] text-accent">Done</span></Link>
            ))}
            {dayPlans.map((s) => (
              <Link key={s.id} href={s.template_id ? `/log/workout?template=${s.template_id}` : "/log"} className="flex items-center gap-2.5 text-[14px]">
                <Dumbbell size={15} className="text-mute" /><span className="flex-1 font-semibold">{nameOf(s)}</span><span className="text-[12px] text-mute">{s.kind === "rest" ? "" : day === todayKey ? "Start" : "Planned"}</span>
              </Link>
            ))}
            {!dayActs.length && !dayPlans.length && (wsOn(day) ? (
              <div className="flex items-center gap-2.5 text-[14px]">
                <Dumbbell size={15} className="text-mute" />
                <div className="min-w-0 flex-1"><div className="italic">{wsOn(day)!.name}</div><div className="text-[11px] text-mute">Suggested: {wsOn(day)!.why}</div></div>
                <AddWorkoutButton day={day} templateId={wsOn(day)!.templateId} name={wsOn(day)!.name} />
              </div>
            ) : <p className="text-[14px] text-mute">No workout planned.</p>)}
          </div>

          <div className="card space-y-3 p-4">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[11px] font-semibold tracking-[0.12em] text-mute uppercase">Meals</h3>
              <Link href={`/food?day=${day}`} className="text-[12px] font-semibold text-accent">Log or plan</Link>
            </div>
            {PLAN_SLOTS.map((slot) => {
              const m = mealsOn_(day, slot);
              const sg = suggOn(day, slot);
              if (!m.length && sg) return <SuggestionCard key={slot} s={sg} weekStart={mondayOf(day)} />;
              return (
                <div key={slot} className="flex items-center gap-2.5 text-[14px]">
                  <Utensils size={15} className={m.length ? "text-meal" : "text-mute/60"} />
                  <span className="w-[74px] shrink-0 text-[12px] text-mute">{SLOT_NAME[slot]}</span>
                  <span className={`flex-1 truncate ${m.length ? "font-semibold" : "text-mute/70"}`}>{m.length ? m.map((x) => x.title).join(", ") : "Not planned"}</span>
                  {m[0] && <span className="tabular text-[12px] text-mute">{(m[0].data as { kcal?: number })?.kcal ?? ""} kcal</span>}
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-[26px] font-semibold">The week</h2>
            <div className="flex gap-1 text-[12px] font-semibold">
              <Link href={`/plan?d=${day}&w=this`} className={`border px-2.5 py-1 ${weekStart === thisMonday ? "border-ink bg-ink text-card" : "border-line text-mute"}`}>This</Link>
              <Link href={`/plan?d=${day}&w=next`} className={`border px-2.5 py-1 ${weekStart === addDays(thisMonday, 7) ? "border-ink bg-ink text-card" : "border-line text-mute"}`}>Next</Link>
            </div>
          </div>
          {mealsOn ? (
            <SuggestActions weekStart={weekStart} hasSuggestions={((sugg ?? []) as SuggestionView[]).some((s) => s.day >= weekStart && s.day <= weekDays[6]!)} open={((sugg ?? []) as SuggestionView[]).filter((s) => s.status === "suggested" && s.day >= weekStart && s.day <= weekDays[6]!).length} />
          ) : (
            <Link href="/me/settings#features" className="block text-[13px] font-semibold text-accent">Turn on meal suggestions to fill the week from your calendar →</Link>
          )}
          <ul className="card divide-y divide-line">
            {weekDays.map((d) => {
              const w = actsOn(d).filter((a) => a.type !== "meal").map((a) => a.title)[0] ?? plansOn(d).map(nameOf)[0] ?? null;
              const ws = !w ? wsOn(d) : undefined;
              const evs = evOn(d);
              return (
                <li key={d} className={`px-3.5 py-3 ${d < todayKey ? "opacity-55" : ""}`}>
                  <div className="flex items-center gap-2">
                    <Link href={`/plan?d=${d}`} className={`w-[58px] shrink-0 text-[13px] font-semibold ${d === day ? "text-accent" : ""}`}>{d === todayKey ? "Today" : shortDay(d)}</Link>
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px]">
                      <Dumbbell size={13} className="shrink-0 text-mute" />
                      {w ? <span className="truncate font-semibold">{w}</span> : ws ? <span className="truncate text-mute italic">{ws.name}?</span> : <span className="text-mute/60">–</span>}
                    </div>
                    {ws && d >= todayKey && <AddWorkoutButton day={d} templateId={ws.templateId} name={ws.name} />}
                    {!w && !ws && d >= todayKey && <Link href={`/schedule?w=${weekStart}`} aria-label="Plan a workout" className="p-1 text-mute"><Plus size={15} /></Link>}
                  </div>
                  <div className="mt-1.5 flex gap-1.5 pl-[66px]">
                    {PLAN_SLOTS.map((slot) => {
                      const m = mealsOn_(d, slot);
                      const sg = suggOn(d, slot);
                      return (
                        <Link key={slot} href={`/plan?d=${d}`} className={`min-w-0 flex-1 truncate border px-1.5 py-1 text-[11px] ${m.length ? "border-meal/50 bg-meal/10" : sg ? "border-dashed border-meal/60 text-mute italic" : "border-line text-mute/60"}`}>
                          {m.length ? m[0]!.title : sg ? sg.title : SLOT_NAME[slot]}
                        </Link>
                      );
                    })}
                  </div>
                  {evs.length > 0 && (
                    <div className="mt-1 flex items-center gap-1.5 truncate pl-[66px] text-[11px] text-mute">
                      {evs.slice(0, 2).map((e, i) => <span key={i} className="flex items-center gap-1 truncate"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: kindColor(e.kind) }} />{e.title}</span>)}
                      {evs.length > 2 && <span>+{evs.length - 2}</span>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] text-mute">Solid boxes are planned meals, dashed ones are suggestions. Workouts with a ? are suggested for free days in your calendar.</p>
          <WeekModePicker weekStart={weekStart} current={modeRow ? { mode: String(modeRow.mode), reasons: (modeRow.reasons as string[]) ?? [], pause_tracking: !!modeRow.pause_tracking, cycle_day: (modeRow.cycle_day as number | null) ?? null } : null} />
        </section>
      </div>
    </div>
  );
}
