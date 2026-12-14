import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { ScheduleEditor } from "@/components/schedule-editor";
import { type ScheduleRow } from "@/components/week-view";
import { Avatar } from "@/components/avatar";
import { AddPlan, CopyWeek, RemovePlan } from "@/components/week-actions";
import { TYPE_STYLE } from "@/components/activity-card";
import { circle } from "@/lib/feed";
import { viewerClock } from "@/lib/time";
import { addDays, dayKeyOf, dayRange, mondayOf } from "@/lib/macros";
import { loadScores } from "@/lib/scores";
import { issueOf } from "@/lib/issues";

export const dynamic = "force-dynamic";

const SLOTS = [
  ["breakfast", "Breakfast"],
  ["lunch", "Lunch"],
  ["dinner", "Dinner"],
  ["snack", "Snack"],
] as const;

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ who?: string; w?: string; wk?: string }> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireUser();
  const { weekday, todayKey, offset } = await viewerClock();
  const { ids } = await circle(supabase, user.id);
  const { data: people } = await supabase.from("profiles").select("id, display_name, username").in("id", ids);
  const target = sp.who && ids.includes(sp.who) ? sp.who : user.id;
  const mine = target === user.id;

  const thisWeek = mondayOf(todayKey);
  const nextWeek = addDays(thisWeek, 7);
  const asked = sp.w && /^\d{4}-\d{2}-\d{2}$/.test(sp.w) ? mondayOf(sp.w) : sp.wk === "next" ? nextWeek : thisWeek;
  const week = asked > addDays(thisWeek, 14) ? addDays(thisWeek, 14) : asked;
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const from = dayRange(week, offset).start.toISOString();
  const to = dayRange(days[6]!, offset).end.toISOString();
  const futureWeek = week >= thisWeek;

  const [{ data: rows }, { data: templates }, { data: acts }, scores] = await Promise.all([
    supabase.from("schedule_items").select("id, weekday, day, kind, label, template_id, workout_templates(name, color)").eq("user_id", target).or(`day.is.null,and(day.gte.${week},day.lte.${days[6]})`).order("created_at"),
    supabase.from("workout_templates").select("id, name").eq("user_id", user.id).is("archived_at", null).order("position").order("created_at"),
    supabase.from("activities").select("id, type, title, performed_at").eq("user_id", target).in("type", ["workout", "run", "swim", "activity"]).gte("performed_at", from).lt("performed_at", to).order("performed_at"),
    loadScores(supabase, target, week, 7, offset),
  ]);
  const recurring: ScheduleRow[] = (rows ?? [])
    .filter((r) => !r.day)
    .map((r) => ({ id: r.id, weekday: r.weekday, kind: r.kind, label: r.label, template: r.workout_templates as unknown as { name: string; color: string } | null }));
  const nameOf = (r: { kind: string; label: string | null; workout_templates: unknown }) =>
    (r.workout_templates as { name: string } | null)?.name ?? r.label ?? r.kind[0]!.toUpperCase() + r.kind.slice(1);
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", ...o });
  const weekLabel = week === thisWeek ? "This week" : week === nextWeek ? "Next week" : week === addDays(thisWeek, -7) ? "Last week" : `${fmt(week, { day: "numeric", month: "short" })} – ${fmt(days[6]!, { day: "numeric", month: "short" })}`;
  const q = (w: string) => `/schedule?${new URLSearchParams({ ...(sp.who ? { who: sp.who } : {}), w })}`;
  const doneOn = new Set((acts ?? []).map((a) => dayKeyOf(a.performed_at, offset)));

  return (
    <div>
      <PageHeader title="Week" />
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3">
        {(people ?? [])
          .sort((a, b) => (a.id === user.id ? -1 : b.id === user.id ? 1 : 0))
          .map((p) => (
            <Link
              key={p.id}
              href={p.id === user.id ? `/schedule?w=${week}` : `/schedule?who=${p.id}&w=${week}`}
              className={`flex h-11 shrink-0 items-center gap-2 rounded-full pr-4 pl-1.5 text-[14px] font-semibold ${p.id === target ? "bg-ink text-bg" : "bg-raised text-mute"}`}
            >
              <Avatar name={p.display_name} size={30} seed={p.id} />
              {p.id === user.id ? "You" : p.display_name.split(" ")[0]}
            </Link>
          ))}
      </div>

      <div className="flex items-center justify-between px-4 pb-3">
        <Link href={q(addDays(week, -7))} aria-label="Previous week" className="flex h-10 w-10 items-center justify-center rounded-full bg-raised"><ChevronLeft size={20} /></Link>
        <div className="text-center">
          <div className="font-display text-[18px] font-bold">{weekLabel}</div>
          {week !== thisWeek && <Link href={q(thisWeek)} className="text-[12px] font-semibold text-accent">Back to this week</Link>}
        </div>
        <Link href={q(addDays(week, 7))} aria-label="Next week" className={`flex h-10 w-10 items-center justify-center rounded-full bg-raised ${week >= addDays(thisWeek, 14) ? "pointer-events-none opacity-30" : ""}`}><ChevronRight size={20} /></Link>
      </div>

      <ol className="space-y-3 px-4">
        {days.map((day, i) => {
          const s = scores[i]!;
          const isToday = day === todayKey;
          const past = day < todayKey;
          const done = (acts ?? []).filter((a) => dayKeyOf(a.performed_at, offset) === day);
          const plans = (rows ?? []).filter((r) => (r.day ? r.day === day : futureWeek && r.weekday === i && !past));
          const openPlans = plans.filter((p) => !done.some((a) => a.title.toLowerCase() === nameOf(p).toLowerCase()));
          const m = s.macros;
          return (
            <li key={day} className={`card overflow-hidden ${isToday ? "ring-1 ring-accent/70" : ""}`}>
              <div className={`flex items-center gap-2 border-b border-line px-3.5 py-2.5 ${isToday ? "bg-accent/8" : ""}`}>
                <span className={`font-display text-[17px] font-bold ${isToday ? "text-accent" : ""}`}>{fmt(day, { weekday: "short" })}</span>
                <span className="text-[13px] text-mute">{fmt(day, { day: "numeric", month: "short" })}</span>
                {s.issues.length > 0 && <span className="text-[13px]">{s.issues.map((x) => issueOf(x).emoji).join("")}</span>}
                <span className="flex-1" />
                {s.paused ? (
                  <span className="text-[12px] text-mute">Scores paused</span>
                ) : (
                  <span className="tabular flex items-center gap-2 text-[12px]">
                    <span className="rounded-md bg-run/15 px-1.5 py-0.5 font-bold text-run">Activity {past || isToday ? (s.scores.activity ?? "–") : "–"}</span>
                    <span className="rounded-md bg-meal/15 px-1.5 py-0.5 font-bold text-meal">Macros {s.scores.macros ?? "–"}</span>
                  </span>
                )}
              </div>
              <div className="space-y-2 px-3.5 py-2.5">
                <ul className="space-y-1">
                  {done.map((a) => {
                    const st = TYPE_STYLE[a.type as keyof typeof TYPE_STYLE];
                    const Icon = st.icon;
                    return (
                      <li key={a.id}>
                        <Link href={`/activity/${a.id}`} className="flex items-center gap-2 text-[14px]">
                          <Icon size={15} style={{ color: st.color }} />
                          <span className="flex-1 truncate font-semibold">{a.title}</span>
                          <Check size={15} className="text-accent" />
                        </Link>
                      </li>
                    );
                  })}
                  {openPlans.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 text-[14px]">
                      <span className="h-[15px] w-[15px] rounded-full border-2 border-dashed border-mute/60" />
                      {mine && p.template_id && !past ? (
                        <Link href={`/log/workout?template=${p.template_id}`} className="flex-1 truncate">{nameOf(p)}</Link>
                      ) : (
                        <span className={`flex-1 truncate ${p.kind === "rest" ? "text-mute" : ""}`}>{nameOf(p)}</span>
                      )}
                      <span className="text-[11px] text-mute">{p.day ? "Planned" : "Every week"}</span>
                      {mine && p.day && <RemovePlan id={p.id} />}
                    </li>
                  ))}
                  {!done.length && !openPlans.length && <li className="text-[13px] text-mute">{past ? "No training" : "Nothing planned"}</li>}
                </ul>
                {mine && !past && <AddPlan day={day} templates={templates ?? []} />}
                <ul className="divide-y divide-line/60 rounded-lg bg-raised/50 px-2.5">
                  {SLOTS.map(([slot, label]) => {
                    const meals = m.meals.filter((x) => x.slot === slot);
                    const skipped = m.skipped.includes(slot);
                    const href = `/food?day=${day}`;
                    return (
                      <li key={slot} className="flex items-center gap-2 py-1.5 text-[13px]">
                        <span className="w-[68px] shrink-0 text-mute">{label}</span>
                        <span className="min-w-0 flex-1 truncate">{meals.length ? meals.map((x) => x.title).join(", ") : skipped ? <span className="text-mute">Skipped</span> : ""}</span>
                        {mine && !meals.length && !skipped && (
                          <Link href={`/log/meal?slot=${slot}&day=${day}`} aria-label={`Add ${label.toLowerCase()}`} className="flex items-center gap-0.5 text-[12px] font-semibold text-mute"><Plus size={13} /> Add</Link>
                        )}
                        {mine && meals.length > 0 && <Link href={href} aria-label="Open day" className="text-mute"><ChevronRight size={14} /></Link>}
                      </li>
                    );
                  })}
                </ul>
                {m.meals.length > 0 && (
                  <div className="tabular text-[12px] text-mute">
                    <span className="font-semibold text-ink">{m.totals.kcal}</span>
                    {m.targets.kcal ? ` / ${m.targets.kcal}` : ""} kcal · P {m.totals.protein_g}g · C {m.totals.carbs_g}g · F {m.totals.fat_g}g · Fibre {m.totals.fibre_g}g{m.hit ? " · on target" : ""}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {mine && (doneOn.size > 0 || (rows ?? []).some((r) => r.day) || scores.some((s) => s.macros.meals.length)) && week <= thisWeek && (
        <div className="px-4 pt-4">
          <CopyWeek from={week} thisWeek={thisWeek} nextWeek={nextWeek} />
        </div>
      )}

      {mine && (
        <details className="px-4 pt-6 pb-6">
          <summary className="font-display cursor-pointer text-[18px] font-bold">Your regular week</summary>
          <p className="mt-1 mb-3 text-[12px] text-mute">Workouts that repeat every week. They show on each day above from this week on.</p>
          <ScheduleEditor items={recurring} today={weekday} done={[...doneOn].filter((d) => d >= thisWeek && d <= addDays(thisWeek, 6)).map((d) => (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7)} templates={templates ?? []} />
        </details>
      )}
    </div>
  );
}
