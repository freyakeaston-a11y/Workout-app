import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays } from "@/lib/macros";
import { loadScores } from "@/lib/scores";
import { featureOn } from "@/lib/features";
import { DAILY_INPUTS, FEELINGS } from "@/lib/daily";
import { findInsights, wellbeingOf } from "@/lib/insights";
import { SideMenu } from "@/components/side-menu";
import { foodStats, exerciseStats, feelingWeeks } from "@/lib/analytics";
import { mySettings } from "@/lib/my-settings";
import { goalSummary, hasGoal } from "@/lib/health-goal";
import { Bars as BarChart, LineCompare, Sparkline, weekLabel } from "@/components/charts";
import { ChevronRight } from "lucide-react";
import { FeatureOff } from "@/components/feature-off";

export const dynamic = "force-dynamic";

const TREND_FEELINGS = [
  { key: "happiness", label: "Happy", color: "var(--color-accent)" },
  { key: "anxiety", label: "Anxious", color: "var(--color-run)" },
  { key: "tiredness", label: "Tired", color: "var(--color-lift)" },
  { key: "stress", label: "Stressed", color: "var(--color-meal)" },
];
const MACRO_LABEL: Record<string, string> = { kcal: "Calories", protein_g: "Protein", carbs_g: "Carbs", fat_g: "Fat", fibre_g: "Fibre" };

function Bars({ values, color, max = 100 }: { values: (number | null)[]; color: string; max?: number }) {
  return (
    <div className="flex h-24 items-end gap-[2px]">
      {values.map((v, i) => (
        <div key={i} className="flex h-full flex-1 flex-col justify-end">
          <div className="rounded-sm" style={{ height: v == null ? "2px" : `${Math.max(4, (v / max) * 100)}%`, background: v == null ? "var(--color-line)" : color }} />
        </div>
      ))}
    </div>
  );
}

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const sp = await searchParams;
  const n = [30, 90].includes(Number(sp.n)) ? Number(sp.n) : 30;
  const [{ supabase, user }, { todayKey, offset }] = await Promise.all([requireUser(), viewerClock()]);
  // One load of 120 days serves the insights and the 30 or 90 day views.
  const [{ data: p }, longDays, { data: setRows }, settings] = await Promise.all([
    supabase.from("profiles").select("features, input_options, output_options").eq("id", user.id).single(),
    loadScores(supabase, user.id, addDays(todayKey, -119), 120, offset),
    supabase
      .from("workout_sets")
      .select("reps, weight_kg, activity_id, exercise_id, exercises(name, muscle_group), activities!inner(performed_at)")
      .eq("user_id", user.id)
      .gte("activities.performed_at", new Date(Date.now() - n * 86400000).toISOString())
      .limit(5000),
    mySettings(supabase, user.id).catch(() => null),
  ]);
  const days = longDays.slice(-n);
  const food = foodStats(days);
  const lifts = exerciseStats(
    (setRows ?? []).map((r) => {
      const ex = r.exercises as unknown as { name: string; muscle_group: string | null } | null;
      return { reps: r.reps, weight_kg: Number(r.weight_kg), activity_id: r.activity_id, exercise_id: r.exercise_id, performed_at: (r.activities as unknown as { performed_at: string }).performed_at, name: ex?.name ?? "Exercise", muscle_group: ex?.muscle_group ?? null };
    }),
    n / 7,
  );
  const fw = feelingWeeks(days, TREND_FEELINGS.map((f) => f.key));
  const anyFeelings = days.some((d) => Object.keys(d.detail.feelings).length > 0);
  const anyInputs = days.some((d) => Object.keys(d.detail.inputs).length > 0);
  const habitRows = DAILY_INPUTS.map((k) => {
    const tracked = days.filter((d) => k.habit(d.detail.inputs[k.key]) != null);
    return { label: k.habitLabel, done: tracked.filter((d) => k.habit(d.detail.inputs[k.key]) === true).length, tracked: tracked.length };
  }).filter((h) => h.tracked > 0);
  const inputs = (p?.input_options as string[] | null) ?? [];
  const outputs = (p?.output_options as string[] | null) ?? [];
  const insights = findInsights(longDays, inputs, outputs);
  const wb = days.map((d) => wellbeingOf(d, inputs));
  const wbVals = wb.filter((v): v is number => v != null);
  const checkins = days.filter((d) => d.checkin?.done || Object.keys(d.detail.feelings).length > 0);
  const count = (pick: (d: (typeof days)[0]) => string[]) => {
    const m = new Map<string, number>();
    for (const d of checkins) for (const x of pick(d)) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const topIn = count((d) => [...(d.checkin?.inputs ?? []), ...DAILY_INPUTS.filter((k) => k.habit(d.detail.inputs[k.key]) === true).map((k) => k.habitLabel)]);
  const topOut = count((d) => [...(d.checkin?.outputs ?? []), ...FEELINGS.filter((f) => (d.detail.feelings[f.key] ?? 0) >= 4).map((f) => f.high)]);
  const avg = (xs: (number | null | undefined)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : "–"; };

  return (
    <div>
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-bg/85 px-4 pt-3 pb-3 backdrop-blur-xl">
        <SideMenu />
        <h1 className="font-display flex-1 text-[26px] font-bold">Stats</h1>
        <div className="flex rounded-lg border border-line p-0.5 text-[12px] font-semibold">
          {[30, 90].map((x) => <Link key={x} href={`/stats?n=${x}`} className={`rounded-md px-2.5 py-1 ${x === n ? "bg-ink text-bg" : "text-mute"}`}>{x} days</Link>)}
        </div>
      </header>
      <div className="space-y-4 px-4 pb-8">
        {!featureOn(p?.features, "stats") && <FeatureOff feature="stats" text="Turn on Stats to get a notification when a new insight appears." />}

        <nav className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {[["#goal", "Goal"], ["#food", "Food"], ["#exercise", "Exercise"], ["#feel", "How you feel"]].map(([h, l]) => (
            <a key={h} href={h} className="chip shrink-0">{l}</a>
          ))}
        </nav>

        <Link id="goal" href="/me/goal" className="card flex scroll-mt-20 items-center gap-3 p-4">
          {settings?.goal_review ? <span className="font-display tabular text-[32px] leading-none font-bold text-accent">{Math.round(settings.goal_review.score)}</span> : null}
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] text-mute">Health goal</span>
            <span className="block truncate text-[15px] font-semibold">{settings && hasGoal(settings.health_goal) ? goalSummary(settings.health_goal) : "Set a goal to be judged against"}</span>
            {settings?.goal_review && <span className="block truncate text-[12px] text-mute">{settings.goal_review.verdict}</span>}
          </span>
          <ChevronRight size={18} className="text-mute" />
        </Link>

        <section id="food" className="scroll-mt-20 space-y-3">
          <h2 className="font-display text-[20px] font-bold">Food</h2>
          {food.logged === 0 ? (
            <p className="card p-4 text-[14px] text-mute">Log meals to see what you eat and how it lines up with your targets.</p>
          ) : (
            <>
              <div className="card p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-[13px] font-bold">An average logged day</span>
                  <span className="tabular text-[11px] text-mute">{food.logged} of {food.days} days logged · {food.hits} on target</span>
                </div>
                <table className="mt-2 w-full text-[13px]">
                  <tbody>
                    {food.averages.map((a) => (
                      <tr key={a.key} className="border-t border-line first:border-0">
                        <td className="py-1.5">{MACRO_LABEL[a.key]}</td>
                        <td className="tabular text-right font-semibold">{a.avg ?? "–"}{a.key === "kcal" ? "" : "g"}</td>
                        <td className="tabular w-20 text-right text-mute">{a.target ? `/ ${a.target}${a.key === "kcal" ? "" : "g"}` : ""}</td>
                        <td className={`tabular w-14 text-right text-[12px] font-semibold ${a.pct == null ? "" : Math.abs(a.pct - 100) <= 10 || (a.key === "fibre_g" && a.pct >= 100) ? "text-accent" : "text-danger"}`}>{a.pct != null ? `${a.pct}%` : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {food.split && (
                  <div className="mt-3">
                    <div className="flex h-3 overflow-hidden rounded-full">
                      <div style={{ width: `${food.split.protein}%`, background: "var(--color-run)" }} />
                      <div style={{ width: `${food.split.carbs}%`, background: "var(--color-meal)" }} />
                      <div style={{ width: `${food.split.fat}%`, background: "var(--color-lift)" }} />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-mute"><span>Protein {food.split.protein}%</span><span>Carbs {food.split.carbs}%</span><span>Fat {food.split.fat}%</span></div>
                  </div>
                )}
              </div>
              <div className="card p-4">
                <div className="mb-1 text-[13px] font-bold">Calories by day of the week</div>
                <BarChart values={food.byWeekday.map((d) => d.kcal)} labels={food.byWeekday.map((d) => d.label)} color="var(--color-meal)" goal={food.targets.kcal} />
              </div>
              <div className="card p-4">
                <div className="text-[13px] font-bold">What you eat most</div>
                <ul className="mt-1 divide-y divide-line">
                  {food.most.map((m) => (
                    <li key={m.title} className="flex items-center gap-2 py-1.5 text-[13px]">
                      <span className="min-w-0 flex-1 truncate">{m.title}</span>
                      <span className="tabular text-[11px] text-mute">{m.n}× · {m.kcal} kcal · {m.protein}g P</span>
                    </li>
                  ))}
                </ul>
              </div>
              {(food.protein.length > 0 || food.fibre.length > 0) && (
                <div className="grid grid-cols-2 gap-2">
                  {[["Best protein for the calories", food.protein.map((m) => `${m.title} (${m.protein}g)`)], ["Most fibre", food.fibre.map((m) => `${m.title} (${m.fibre}g)`)]].map(([t, xs]) => (
                    <div key={t as string} className="card p-3">
                      <div className="mb-1 text-[12px] font-semibold text-mute">{t as string}</div>
                      <ul className="space-y-0.5 text-[12px]">{(xs as string[]).map((x) => <li key={x} className="truncate">{x}</li>)}</ul>
                    </div>
                  ))}
                </div>
              )}
              {(food.onTarget.length > 0 || food.offTarget.length > 0) && (
                <div className="card space-y-1.5 p-4 text-[13px]">
                  <div className="text-[13px] font-bold">Your on-target days</div>
                  {food.onTarget.length > 0 && <p><span className="text-accent">More often with:</span> {food.onTarget.map((m) => m.title).join(", ")}</p>}
                  {food.offTarget.length > 0 && <p><span className="text-danger">Less often with:</span> {food.offTarget.map((m) => m.title).join(", ")}</p>}
                  <p className="text-[11px] text-mute">A pattern, not proof of cause.</p>
                </div>
              )}
            </>
          )}
        </section>

        <section id="exercise" className="scroll-mt-20 space-y-3">
          <h2 className="font-display text-[20px] font-bold">Exercise</h2>
          {lifts.exercises.length === 0 ? (
            <p className="card p-4 text-[14px] text-mute">Log gym workouts to see each exercise&apos;s progress and how evenly you train.</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[[lifts.sessionCount, "Gym sessions"], [lifts.exercises.length, "Exercises"], [lifts.improving, "Getting stronger"]].map(([v, l]) => (
                  <div key={l as string} className="card py-2.5"><div className="font-display tabular text-[22px] font-bold">{v}</div><div className="text-[11px] text-mute">{l}</div></div>
                ))}
              </div>
              <div className="card p-4">
                <div className="text-[13px] font-bold">Each exercise</div>
                <p className="text-[11px] text-mute">Strength is the best estimated one-rep max each session (reps for bodyweight moves).</p>
                <ul className="mt-1 divide-y divide-line">
                  {lifts.exercises.slice(0, 12).map((e) => (
                    <li key={e.id}>
                      <Link href={`/exercise/${e.id}`} className="flex items-center gap-2 py-2 text-[13px]">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{e.name}</span>
                          <span className="block text-[11px] text-mute">{e.group} · {e.sessions} sessions · best {e.best}{e.weighted ? " kg" : " reps"}</span>
                        </span>
                        <Sparkline values={e.trend} color={(e.change ?? 0) > 0 ? "var(--color-accent)" : "var(--color-mute)"} />
                        <span className={`tabular w-11 text-right text-[12px] font-semibold ${e.change == null ? "text-mute" : e.change > 0 ? "text-accent" : e.change < 0 ? "text-danger" : "text-mute"}`}>{e.change == null ? "–" : `${e.change > 0 ? "+" : ""}${e.change}%`}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="card space-y-2 p-4">
                <div className="flex items-baseline justify-between"><span className="text-[13px] font-bold">Sets a week, by muscle</span><span className="text-[11px] text-mute">10+ is a good aim for growth</span></div>
                {lifts.perWeek.map((g) => (
                  <div key={g.group} className="flex items-center gap-3 text-[13px]">
                    <span className="w-24 truncate">{g.group}</span>
                    <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-raised">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, (100 * g.sets) / 20)}%`, background: g.sets >= 10 ? "var(--color-accent)" : "var(--color-meal)" }} />
                      <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-ink/40" />
                    </div>
                    <span className="tabular w-8 text-right text-mute">{g.sets}</span>
                  </div>
                ))}
              </div>
              {lifts.stalled.length > 0 && (
                <p className="card p-4 text-[13px]"><b>Stalled:</b> {lifts.stalled.slice(0, 4).map((e) => e.name).join(", ")}. Try a few weeks of a different rep range, or add a set.</p>
              )}
            </>
          )}
        </section>

        <h2 id="feel" className="font-display scroll-mt-20 pt-1 text-[20px] font-bold">How you feel</h2>
        <section className="card p-4">
          <div className="flex items-end justify-between">
            <div>
              <div className="text-[12px] text-mute">Wellbeing score, average</div>
              <div className="font-display tabular text-[36px] leading-none font-bold text-accent">{wbVals.length ? Math.round(wbVals.reduce((a, b) => a + b, 0) / wbVals.length) : "–"}</div>
            </div>
            <div className="text-right text-[11px] text-mute">Your habits, sleep, water,<br />activity and fun. Days with<br />no data are left out.</div>
          </div>
          <div className="mt-3"><Bars values={wb} color="var(--color-accent)" /></div>
        </section>

        <section className="grid grid-cols-3 gap-2">
          {[
            ...FEELINGS.map((f) => [f.label, avg(days.map((d) => d.detail.feelings[f.key])), days.filter((d) => d.detail.feelings[f.key] != null).length] as const),
            ["Energy", avg(days.map((d) => d.checkin?.energy)), days.filter((d) => d.checkin?.energy != null).length] as const,
            ["Fun", avg(days.map((d) => d.detail.fun)), days.filter((d) => d.detail.fun != null).length] as const,
          ].filter(([, v]) => v !== "–").map(([l, v, c]) => (
            <div key={l} className="card p-3">
              <div className="truncate text-[11px] text-mute">{l}</div>
              <div className="font-display tabular text-[24px] font-bold">{v}</div>
              <div className="text-[11px] text-mute">of 5, {c} days</div>
            </div>
          ))}
        </section>

        {anyFeelings && fw.length > 1 && (
          <section className="card p-4">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[13px] font-bold">Feelings by week</span>
              <span className="flex flex-wrap gap-2.5 text-[11px] text-mute">{TREND_FEELINGS.map((f) => <span key={f.key} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: f.color }} />{f.label}</span>)}</span>
            </div>
            <LineCompare labels={fw.map((w) => weekLabel(w.start))} range={[1, 5]} series={TREND_FEELINGS.map((f) => ({ label: f.label, color: f.color, values: fw.map((w) => w.values[f.key] ?? null) }))} height={120} />
          </section>
        )}
        {anyInputs && habitRows.length > 0 && (
          <section className="card space-y-2 p-4">
            <div className="text-[13px] font-bold">Your inputs</div>
            {habitRows.map((h) => (
              <div key={h.label} className="flex items-center gap-3 text-[13px]">
                <span className="w-36 truncate">{h.label}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{ width: `${(100 * h.done) / h.tracked}%` }} /></div>
                <span className="tabular w-12 text-right text-mute">{h.done}/{h.tracked}</span>
              </div>
            ))}
          </section>
        )}

        <section className="space-y-2">
          <h2 className="font-display text-[18px] font-bold">What drives how you feel</h2>
          {insights.length === 0 ? (
            <p className="card p-4 text-[14px] text-mute">
              {checkins.length < 8 ? `Insights start after a couple of weeks of rating how you feel (${checkins.length} days so far). Each habit needs at least 4 days with it and 4 without.` : "No strong patterns yet. Keep checking in: patterns show up as more days come in."}
            </p>
          ) : (
            <ul className="space-y-2">
              {insights.slice(0, 12).map((x) => (
                <li key={x.key} className="card flex gap-3 p-3.5">
                  <Lightbulb size={17} className={`mt-0.5 shrink-0 ${x.withRate > x.withoutRate === ["Calm", "Happy", "Focused", "Motivated", "Body feels good", "A fun day"].includes(x.output) ? "text-accent" : "text-meal"}`} />
                  <div className="text-[14px]">
                    {x.text}
                    <div className="mt-0.5 text-[11px] text-mute">From {x.n} days. A pattern, not proof of cause.</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {(topIn.length > 0 || topOut.length > 0) && (
          <section className="grid grid-cols-2 gap-2">
            {[["Most done", topIn], ["Felt most", topOut]].map(([title, list]) => (
              <div key={title as string} className="card p-3">
                <div className="mb-1.5 text-[12px] font-semibold text-mute">{title as string}</div>
                <ul className="space-y-1">
                  {(list as [string, number][]).slice(0, 6).map(([k, c]) => (
                    <li key={k} className="flex justify-between gap-2 text-[13px]"><span className="truncate">{k}</span><span className="tabular text-mute">{c}</span></li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
