import { AlertTriangle } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { mySettings } from "@/lib/my-settings";
import { goalSummary, hasGoal } from "@/lib/health-goal";
import { PageHeader } from "@/components/page-header";
import { AddWorkoutButton, GoalForm, ReviewButton, SaveGoalMealButton, UseTargetsButton } from "@/components/goal-bits";

export const dynamic = "force-dynamic";
// Making a plan asks Claude and can take a minute.
export const maxDuration = 180;

const ago = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

/** Your health goal: describe it, get a plan, load bits of it into the app, and get judged against it. */
export default async function GoalPage() {
  const { supabase, user } = await requireUser();
  const [s, { data: p }] = await Promise.all([mySettings(supabase, user.id), supabase.from("profiles").select("target_kcal, target_protein_g, target_carbs_g, target_fat_g, target_fibre_g").eq("id", user.id).single()]);
  const plan = s.goal_plan;
  const review = s.goal_review;
  const usingTargets = !!plan && Math.round(plan.targets.kcal) === Number(p?.target_kcal) && Math.round(plan.targets.protein_g) === Number(p?.target_protein_g);

  return (
    <div>
      <PageHeader title="Health goal" back="/me/settings" />
      <div className="space-y-6 px-4 pb-10">
        {hasGoal(s.health_goal) && <p className="text-[14px] text-mute">{goalSummary(s.health_goal)}</p>}

        {plan && (
          <>
            <section className="card space-y-3 p-4">
              <p className="font-display text-[19px] leading-snug font-bold">{plan.headline}</p>
              {review ? (
                <div className="space-y-2 border-t border-line pt-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[13px] font-bold">How you&apos;re doing</span>
                    <span className="text-[11px] text-mute">Checked {ago(s.goal_review_at)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-display tabular text-[40px] leading-none font-bold">{Math.round(review.score)}</span>
                    <p className="flex-1 text-[13px] leading-snug">{review.verdict}</p>
                  </div>
                  {review.going_well.length > 0 && <ul className="space-y-1 text-[13px]">{review.going_well.map((x) => <li key={x} className="flex gap-2"><span className="text-accent">✓</span>{x}</li>)}</ul>}
                  {review.change.length > 0 && (
                    <ul className="space-y-1.5">
                      {review.change.map((c) => <li key={c.what} className="border-l-2 border-meal/60 pl-3 text-[13px]"><b>{c.what}.</b> {c.how}</li>)}
                    </ul>
                  )}
                </div>
              ) : null}
              <ReviewButton again={!!review} />
            </section>

            <section className="card space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold">Daily targets</h2>
                {usingTargets ? <span className="text-[12px] font-semibold text-accent">Your current targets</span> : <UseTargetsButton />}
              </div>
              <div className="grid grid-cols-5 gap-1.5 text-center">
                {[
                  ["kcal", Math.round(plan.targets.kcal), ""],
                  ["Protein", Math.round(plan.targets.protein_g), "g"],
                  ["Carbs", Math.round(plan.targets.carbs_g), "g"],
                  ["Fat", Math.round(plan.targets.fat_g), "g"],
                  ["Fibre", Math.round(plan.targets.fibre_g), "g"],
                ].map(([l, v, u]) => (
                  <div key={String(l)} className="bg-raised/60 py-2">
                    <div className="tabular text-[16px] font-bold">{v}{u}</div>
                    <div className="text-[10px] text-mute">{l}</div>
                  </div>
                ))}
              </div>
              <p className="text-[12px] leading-snug text-mute">{plan.targets.why}</p>
              {plan.limits.length > 0 && (
                <ul className="space-y-1 border-t border-line pt-2.5 text-[13px]">
                  {plan.limits.map((l) => <li key={l.name}><b>{l.name}</b> {l.amount} <span className="text-mute">· {l.why}</span></li>)}
                </ul>
              )}
              <div className="grid grid-cols-2 gap-3 border-t border-line pt-2.5 text-[13px]">
                <div><div className="mb-1 text-[11px] font-bold tracking-wide text-accent uppercase">More of</div><ul className="space-y-0.5">{plan.eat_more.map((x) => <li key={x}>{x}</li>)}</ul></div>
                <div><div className="mb-1 text-[11px] font-bold tracking-wide text-danger uppercase">Less of</div><ul className="space-y-0.5">{plan.eat_less.map((x) => <li key={x}>{x}</li>)}</ul></div>
              </div>
            </section>

            <section className="card space-y-2.5 p-4">
              <h2 className="text-[15px] font-bold">Your week</h2>
              <ul className="divide-y divide-line">
                {plan.weekly_activity.map((a) => (
                  <li key={a.name} className="py-2 text-[13px]">
                    <div className="flex justify-between"><b>{a.name}</b><span className="tabular text-mute">{a.per_week}× {a.minutes} min</span></div>
                    <div className="text-[12px] text-mute">{a.why}</div>
                  </li>
                ))}
                <li className="flex justify-between py-2 text-[13px]"><b>Steps</b><span className="tabular text-mute">{Math.round(plan.daily_steps).toLocaleString("en-GB")} a day</span></li>
              </ul>
            </section>

            {plan.workouts.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="font-display text-[18px] font-bold">Workouts for this goal</h2>
                {plan.workouts.map((w, i) => (
                  <div key={w.name} className="card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div><div className="text-[15px] font-bold">{w.name}</div><div className="text-[12px] text-mute">{w.focus}</div></div>
                      <AddWorkoutButton index={i} />
                    </div>
                    <ul className="mt-2 space-y-1 text-[13px]">
                      {w.exercises.map((e) => <li key={e.name} className="flex justify-between gap-2"><span>{e.name}{e.note ? <span className="text-mute"> · {e.note}</span> : null}</span><span className="tabular shrink-0 text-mute">{e.sets}×{e.reps}</span></li>)}
                    </ul>
                  </div>
                ))}
              </section>
            )}

            {plan.meals.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="font-display text-[18px] font-bold">Meals for this goal</h2>
                {plan.meals.map((m, i) => (
                  <div key={m.name} className="card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0"><div className="text-[15px] font-bold">{m.name}</div><div className="text-[11px] text-mute capitalize">{m.slot} · {Math.round(m.kcal)} kcal · {Math.round(m.protein_g)}g protein · {Math.round(m.fibre_g)}g fibre</div></div>
                      <SaveGoalMealButton index={i} />
                    </div>
                    <p className="mt-1.5 text-[12px] text-mute">{m.why}</p>
                    <p className="mt-1 text-[12px]">{m.ingredients.join(", ")}</p>
                  </div>
                ))}
              </section>
            )}

            <section className="card p-4">
              <h2 className="text-[15px] font-bold">What you&apos;re judged on</h2>
              <div className="mt-2 space-y-1.5">
                {plan.judged_on.map((j) => (
                  <div key={j.key} className="flex items-center gap-3 text-[13px]">
                    <span className="w-28 truncate">{j.label}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(j.weight * 100)}%` }} /></div>
                    <span className="tabular w-9 text-right text-mute">{Math.round(j.weight * 100)}%</span>
                  </div>
                ))}
              </div>
            </section>
            {plan.caution && <p className="flex gap-2 text-[12px] text-mute"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{plan.caution}</p>}
            <p className="text-[11px] text-mute">Plan made {ago(s.goal_plan_at)}. Edit your goal below to redo it.</p>
          </>
        )}

        <section className="space-y-2.5">
          <h2 className="font-display text-[18px] font-bold">{plan ? "Your goal" : "Set your goal"}</h2>
          {!plan && <p className="text-[13px] text-mute">Tell the app what you&apos;re working towards. It works out targets, a weekly plan, workouts and meals for it, and checks your logs against it.</p>}
          <GoalForm goal={s.health_goal} hasPlan={!!plan} />
        </section>
      </div>
    </div>
  );
}
