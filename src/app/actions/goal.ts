"use server";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays } from "@/lib/macros";
import { loadScores } from "@/lib/scores";
import { guessMuscle } from "@/lib/muscles";
import { mySettings, QUICK_ACTIVITY_OPTIONS, QUICK_COOKIE } from "@/lib/my-settings";
import { AIMS, goalPrompt, hasGoal, type HealthGoal } from "@/lib/health-goal";
import { GoalPlanSchema, GoalReviewSchema } from "@/lib/health-goal-schema";
import { saveSavedMeal } from "@/app/actions/food";

const MISSING = "Run the latest database update (0012) in Supabase first.";
const missingTable = (e: { message?: string; code?: string } | null) => !!e && (e.code === "42P01" || /my_settings/.test(e.message ?? ""));

async function upsert(values: Record<string, unknown>) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("my_settings").upsert({ user_id: user.id, ...values, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  return error ? { error: missingTable(error) ? MISSING : error.message } : { ok: true as const };
}

export async function setBattleWith(id: string | null) {
  const r = await upsert({ battle_with: id });
  revalidatePath("/me");
  revalidatePath("/battle");
  return r;
}

export async function saveQuickActivities(keys: string[]) {
  const clean = keys.filter((k) => QUICK_ACTIVITY_OPTIONS.some((o) => o.key === k)).slice(0, 5);
  if (!clean.length) return { error: "Pick at least one." };
  // The + menu reads a cookie so it never waits on the database.
  (await cookies()).set(QUICK_COOKIE, clean.join(","), { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax" });
  const r = await upsert({ quick_activities: clean });
  revalidatePath("/", "layout");
  return r;
}

const num = (v: unknown, lo: number, hi: number) => {
  const n = Number(v);
  return v === "" || v == null || !Number.isFinite(n) || n < lo || n > hi ? null : Math.round(n * 10) / 10;
};
const text = (v: unknown, max = 600) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

export async function saveHealthGoal(g: HealthGoal) {
  const clean: HealthGoal = {
    aims: (g.aims ?? []).filter((a) => AIMS.some((x) => x.key === a)),
    muscles: (g.muscles ?? []).map(String).slice(0, 11),
    details: text(g.details, 1500) ?? "",
    age: num(g.age, 10, 110),
    sex: text(g.sex, 30),
    height_cm: num(g.height_cm, 100, 250),
    weight_kg: num(g.weight_kg, 25, 400),
    target_weight_kg: num(g.target_weight_kg, 25, 400),
    body_fat_pct: num(g.body_fat_pct, 2, 70),
    activity_level: text(g.activity_level, 40),
    diet: text(g.diet, 300),
    avoid: text(g.avoid, 300),
    sessions_per_week: num(g.sessions_per_week, 0, 14),
    by_when: text(g.by_when, 60),
  };
  const r = await upsert({ health_goal: clean });
  revalidatePath("/me/goal");
  return r;
}

function client() {
  return new Anthropic();
}

/** Claude turns the goal into targets, a weekly activity mix, workouts, meals and what you'll be judged on. */
export async function makeGoalPlan() {
  if (!process.env.ANTHROPIC_API_KEY) return { error: "The plan needs the Anthropic key in Vercel." };
  const { supabase, user } = await requireUser();
  const s = await mySettings(supabase, user.id);
  if (!hasGoal(s.health_goal)) return { error: "Pick at least one aim or describe your goal first." };
  const { data: templates } = await supabase.from("workout_templates").select("name").eq("user_id", user.id).is("archived_at", null);
  try {
    const res = await client().beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 12000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      // Low effort keeps the plan to well under a minute; the schema carries the structure.
      output_config: { effort: "low", format: betaZodOutputFormat(GoalPlanSchema) },
      system:
        "You are a sports dietitian and strength coach. Build a realistic, evidence-based plan for one person from their goal. " +
        "Use metric units. Be specific with numbers. For cholesterol, favour fibre (especially soluble), unsaturated fats and limits on saturated fat. " +
        "For fat loss, a moderate deficit with high protein. For muscle, progressive overload on the named muscles with enough protein. " +
        "Don't diagnose; add a short caution only where a doctor should be involved.",
      messages: [
        {
          role: "user",
          content:
            `Their goal:\n${goalPrompt(s.health_goal)}\n\n` +
            (templates?.length ? `They already have these gym workouts: ${templates.map((t) => t.name).join(", ")}. New workouts should complement them.\n` : "") +
            "Make the plan.",
        },
      ],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) return { error: "Couldn't make a plan just now. Try rewording the goal." };
    const r = await upsert({ goal_plan: res.parsed_output, goal_plan_at: new Date().toISOString() });
    revalidatePath("/me/goal");
    return r;
  } catch (err) {
    if (err instanceof Anthropic.APIError) return { error: `Plan failed (${err.status ?? "network"}). Try again.` };
    return { error: "Plan failed. Try again." };
  }
}

/** The facts the review and the Stats page look at: the last 14 days in numbers. */
async function lastTwoWeeks() {
  const { supabase, user } = await requireUser();
  const { todayKey, offset } = await viewerClock();
  const first = addDays(todayKey, -14);
  const days = await loadScores(supabase, user.id, first, 14, offset);
  const logged = days.filter((d) => d.macros.meals.length || d.macros.override);
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  const { data: sets } = await supabase
    .from("workout_sets")
    .select("reps, weight_kg, exercises(name, muscle_group), activities!inner(performed_at)")
    .eq("user_id", user.id)
    .gte("activities.performed_at", new Date(Date.now() - 14 * 86400000).toISOString());
  const muscles: Record<string, number> = {};
  for (const s of sets ?? []) {
    const ex = s.exercises as unknown as { name: string; muscle_group: string | null } | null;
    if (!ex) continue;
    const g = ex.muscle_group || guessMuscle(ex.name);
    muscles[g] = (muscles[g] ?? 0) + 1;
  }
  return {
    days_with_food_logged: logged.length,
    average_eaten: logged.length
      ? { kcal: avg(logged.map((d) => d.macros.totals.kcal)), protein_g: avg(logged.map((d) => d.macros.totals.protein_g)), carbs_g: avg(logged.map((d) => d.macros.totals.carbs_g)), fat_g: avg(logged.map((d) => d.macros.totals.fat_g)), fibre_g: avg(logged.map((d) => d.macros.totals.fibre_g)) }
      : null,
    targets: days[0]?.macros.targets,
    meals_eaten: logged.flatMap((d) => d.macros.meals.map((m) => m.title)).slice(0, 60),
    sessions: days.reduce((n, d) => n + d.detail.sessions, 0),
    working_sets_by_muscle: muscles,
    average_steps: avg(days.map((d) => d.detail.steps).filter((x): x is number => x != null)),
    average_sleep_score: avg(days.map((d) => d.scores.sleep).filter((x): x is number => x != null)),
    average_water_ml: avg(days.map((d) => d.detail.water_ml).filter((x) => x > 0)),
  };
}

export async function reviewGoal() {
  if (!process.env.ANTHROPIC_API_KEY) return { error: "The check needs the Anthropic key in Vercel." };
  const { supabase, user } = await requireUser();
  const s = await mySettings(supabase, user.id);
  if (!hasGoal(s.health_goal)) return { error: "Set a goal first." };
  const facts = await lastTwoWeeks();
  try {
    const res = await client().beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 6000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(GoalReviewSchema) },
      system: "You are a supportive sports dietitian and coach. Judge two weeks of logs against the person's goal. Missing data is missing, not zero: say when there isn't enough to judge.",
      messages: [
        {
          role: "user",
          content:
            `Goal:\n${goalPrompt(s.health_goal)}\n\n` +
            (s.goal_plan ? `Their plan's targets: ${JSON.stringify(s.goal_plan.targets)}; limits: ${JSON.stringify(s.goal_plan.limits)}; weekly activity: ${JSON.stringify(s.goal_plan.weekly_activity)}; judged on: ${JSON.stringify(s.goal_plan.judged_on)}\n\n` : "") +
            `Last 14 days:\n${JSON.stringify(facts)}`,
        },
      ],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) return { error: "Couldn't check just now." };
    const r = await upsert({ goal_review: res.parsed_output, goal_review_at: new Date().toISOString() });
    revalidatePath("/me/goal");
    revalidatePath("/stats");
    return r;
  } catch (err) {
    if (err instanceof Anthropic.APIError) return { error: `Check failed (${err.status ?? "network"}).` };
    return { error: "Check failed." };
  }
}

/** Load the plan's numbers into your macro targets (and steps into nothing else). */
export async function applyGoalTargets() {
  const { supabase, user } = await requireUser();
  const s = await mySettings(supabase, user.id);
  const t = s.goal_plan?.targets;
  if (!t) return { error: "Make a plan first." };
  const r = (x: number) => Math.max(0, Math.round(x));
  const { error } = await supabase
    .from("profiles")
    .update({ target_kcal: r(t.kcal), target_protein_g: r(t.protein_g), target_carbs_g: r(t.carbs_g), target_fat_g: r(t.fat_g), target_fibre_g: r(t.fibre_g) })
    .eq("id", user.id);
  revalidatePath("/me");
  revalidatePath("/food");
  revalidatePath("/me/targets");
  return error ? { error: error.message } : { ok: true };
}

export async function addGoalWorkout(index: number) {
  const { supabase, user } = await requireUser();
  const s = await mySettings(supabase, user.id);
  const w = s.goal_plan?.workouts?.[index];
  if (!w) return { error: "That workout isn't in the plan any more." };
  const { data: t, error } = await supabase.from("workout_templates").insert({ user_id: user.id, name: w.name.slice(0, 60), color: "lime", eyebrow: w.focus.slice(0, 40) }).select("id").single();
  if (error || !t) return { error: error?.message ?? "Couldn't add it." };
  for (const [i, e] of w.exercises.entries()) {
    const name = e.name.trim().slice(0, 80);
    const { data: found } = await supabase.from("exercises").select("id").eq("user_id", user.id).ilike("name", name).maybeSingle();
    const exId = found?.id ?? (await supabase.from("exercises").insert({ user_id: user.id, name, muscle_group: guessMuscle(name) }).select("id").single()).data?.id;
    if (!exId) continue;
    await supabase.from("template_exercises").insert({ template_id: t.id, exercise_id: exId, position: i, target_sets: Math.max(1, Math.round(e.sets)), target_reps: Math.max(1, Math.round(e.reps)), target_weight_kg: null });
  }
  revalidatePath("/log");
  return { ok: true, id: t.id };
}

export async function addGoalMeal(index: number) {
  const { supabase, user } = await requireUser();
  const s = await mySettings(supabase, user.id);
  const m = s.goal_plan?.meals?.[index];
  if (!m) return { error: "That meal isn't in the plan any more." };
  return saveSavedMeal({ name: m.name, kcal: m.kcal, protein_g: m.protein_g, carbs_g: m.carbs_g, fat_g: m.fat_g, fibre_g: m.fibre_g, ingredients: m.ingredients });
}

/** Save a meal you already logged (any day) into your saved meals. */
export async function saveLoggedMeal(activityId: string) {
  const { supabase, user } = await requireUser();
  const { data: a } = await supabase.from("activities").select("title, data").eq("id", activityId).eq("user_id", user.id).eq("type", "meal").single();
  if (!a) return { error: "That meal isn't yours." };
  const d = (a.data ?? {}) as Record<string, unknown>;
  const { data: dupe } = await supabase.from("saved_meals").select("id").eq("user_id", user.id).ilike("name", a.title).is("archived_at", null).limit(1);
  if (dupe?.length) return { ok: true, already: true };
  return saveSavedMeal({ name: a.title, kcal: d.kcal, protein_g: d.protein_g, carbs_g: d.carbs_g, fat_g: d.fat_g, fibre_g: d.fibre_g });
}
