import { cleanFeelings, cleanInputs } from "@/lib/daily";
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, dayKeyOf, dayRange, hasTargets, loadDays, type DayView } from "@/lib/macros";
import { INTENSITY, kindOf, type ActivityData, type Intensity } from "@/lib/activities";

export const SCORE_KEYS = ["activity", "macros", "sleep", "hydration", "fun"] as const;
export type ScoreKey = (typeof SCORE_KEYS)[number];
export const SCORE_LABEL: Record<ScoreKey, string> = { activity: "Activity", macros: "Macros", sleep: "Sleep", hydration: "Hydration", fun: "Fun" };
export const SCORE_COLOR: Record<ScoreKey, string> = {
  activity: "var(--color-run)",
  macros: "var(--color-meal)",
  sleep: "var(--color-lift)",
  hydration: "var(--color-swim)",
  fun: "#c4a8d4",
};

export { ISSUES_LIST as ISSUES, issueOf } from "@/lib/issues";

/** Load points: minutes x effort, where 1.0 is a moderate (~6 MET) session. 45 points fills the exercise part of the score. */
export const LOAD_GOAL = 45;
export const STEP_GOAL = 8000;

export type DayScores = {
  day: string;
  paused: boolean;
  issues: string[];
  issue_note: string | null;
  mode: string | null;
  checkin: { energy: number | null; anxiety: number | null; inputs: string[]; outputs: string[]; done: boolean } | null;
  scores: Record<ScoreKey, number | null>;
  detail: { load: number; steps: number | null; steps_from: "device" | "manual" | null; inputs: Record<string, boolean | number>; feelings: Record<string, number>; water_ml: number; water_goal: number; sleep_minutes: number | null; sleep_score: number | null; readiness: number | null; fun: number | null; sessions: number };
  macros: DayView;
};

const hrEffort = (hr: number | null | undefined) => (hr ? Math.max(0.5, Math.min(1.8, (hr - 70) / 50)) : null);

function loadOfActivity(a: { type: string; data: Record<string, unknown>; sets: number }) {
  const d = a.data;
  if (a.type === "activity") {
    const x = d as unknown as ActivityData;
    const eff = (kindOf(x.kind).met / 6) * (INTENSITY[x.intensity as Intensity]?.factor ?? 1);
    return (x.minutes || 0) * (x.estimated ? eff : (hrEffort(x.avg_hr) ?? eff));
  }
  if (a.type === "run") return (Number(d.duration_s) / 60 || 0) * (hrEffort(d.avg_hr as number) ?? 1.5);
  if (a.type === "swim") return (Number(d.duration_s) / 60 || 0) * 1.3;
  if (a.type === "workout") {
    const minutes = Number(d.duration_min) || (a.sets ? Math.max(20, a.sets * 2.5) : 0);
    return minutes * (hrEffort(d.avg_hr as number) ?? 0.85);
  }
  return 0;
}

/** Oura's score when there is one; otherwise a similar 0-100 from duration, efficiency and deep sleep. */
export function sleepScoreOf(h: { sleep_score?: number | null; sleep_minutes?: number | null; efficiency?: number | null; deep_minutes?: number | null } | undefined) {
  if (!h) return null;
  if (h.sleep_score != null) return h.sleep_score;
  if (!h.sleep_minutes) return null;
  const dur = Math.min(1, h.sleep_minutes / 480);
  const eff = (h.efficiency ?? 85) / 100;
  const deep = h.deep_minutes != null ? Math.min(1, h.deep_minutes / 90) : 0.75;
  return Math.round(100 * (0.6 * dur + 0.25 * eff + 0.15 * deep));
}

function macroScore(v: DayView) {
  if (!hasTargets(v.targets) || (!v.meals.length && !v.override)) return null;
  const keys = (["kcal", "protein_g", "carbs_g", "fat_g", "fibre_g"] as const).filter((k) => v.targets[k]);
  // Fibre is a minimum: reaching it is full marks.
  const closeness = keys.map((k) => (k === "fibre_g" ? Math.min(1, v.totals[k] / v.targets[k]!) : Math.max(0, 1 - Math.abs(v.totals[k] - v.targets[k]!) / v.targets[k]!)));
  return Math.round((100 * closeness.reduce((a, b) => a + b, 0)) / keys.length);
}

/** Scores for n days starting at firstDay. */
export async function loadScores(client: SupabaseClient, userId: string, firstDay: string, n: number, offset: number): Promise<DayScores[]> {
  const days = Array.from({ length: n }, (_, i) => addDays(firstDay, i));
  const from = dayRange(days[0]!, offset).start.toISOString();
  const to = dayRange(days[n - 1]!, offset).end.toISOString();
  const [macros, { data: acts }, { data: device }, { data: health }, { data: water }, { data: logs }, { data: prof }, { data: modes }] = await Promise.all([
    loadDays(client, userId, firstDay, n, offset),
    client.from("activities").select("type, performed_at, data, workout_sets(count)").eq("user_id", userId).in("type", ["workout", "run", "swim", "activity"]).gte("performed_at", from).lt("performed_at", to),
    client.from("device_workouts").select("started_at, ended_at, avg_hr").eq("user_id", userId).gte("started_at", from).lt("started_at", to),
    client.from("daily_health").select("day, sleep_minutes, sleep_score, readiness_score, efficiency, deep_minutes, steps").eq("user_id", userId).gte("day", days[0]!).lte("day", days[n - 1]!),
    client.from("water_logs").select("at, ml").eq("user_id", userId).gte("at", from).lt("at", to),
    client.from("day_logs").select("*").eq("user_id", userId).gte("day", days[0]!).lte("day", days[n - 1]!),
    client.from("profiles").select("water_goal_ml").eq("id", userId).single(),
    client.from("week_modes").select("*").eq("user_id", userId).gte("week_start", addDays(days[0]!, -6)).lte("week_start", days[n - 1]!),
  ]);
  const waterGoal = Number(prof?.water_goal_ml) || 2000;
  // Device sessions already attached to a logged entry shouldn't count twice.
  const used = new Set((acts ?? []).flatMap((a) => [String((a.data as Record<string, unknown>).device_started_at ?? ""), new Date(a.performed_at).getTime().toString()]));

  return days.map((day, i) => {
    const mine = (acts ?? []).filter((a) => dayKeyOf(a.performed_at, offset) === day);
    const extra = (device ?? []).filter((d) => dayKeyOf(d.started_at, offset) === day && !used.has(d.started_at) && !used.has(new Date(d.started_at).getTime().toString()));
    const load =
      mine.reduce((n, a) => n + loadOfActivity({ type: a.type, data: a.data as Record<string, unknown>, sets: (a.workout_sets as unknown as { count: number }[])?.[0]?.count ?? 0 }), 0) +
      extra.reduce((n, d) => n + (d.ended_at ? (new Date(d.ended_at).getTime() - new Date(d.started_at).getTime()) / 60000 : 0) * (hrEffort(d.avg_hr) ?? 0.8), 0);
    const h = (health ?? []).find((x) => x.day === day);
    const log = (logs ?? []).find((l) => l.day === day);
    const steps = h?.steps ?? (log?.steps as number | null | undefined) ?? null;
    const stepsFrom = h?.steps != null ? "device" : log?.steps != null ? "manual" : null;
    const e = Math.min(1.5, load / LOAD_GOAL);
    const activity = Math.round(Math.min(100, 100 * (steps != null ? 0.55 * e + 0.45 * Math.min(1.5, steps / STEP_GOAL) : e)));
    const ml = (water ?? []).filter((w) => dayKeyOf(w.at, offset) === day).reduce((n, w) => n + w.ml, 0);
    const fun = log?.fun ?? null;
    const mode = (modes ?? []).find((m) => m.week_start <= day && day <= addDays(m.week_start, 6));
    const paused = !!log?.paused || !!(mode?.mode === "under" && mode.pause_tracking);
    const sleep = sleepScoreOf(h);
    const scores: Record<ScoreKey, number | null> = paused
      ? { activity: null, macros: null, sleep: null, hydration: null, fun: null }
      : { activity, macros: macroScore(macros[i]!), sleep, hydration: Math.round(Math.min(100, (100 * ml) / waterGoal)), fun: fun ? fun * 20 : null };
    return {
      day,
      paused,
      issues: [...new Set([...((log?.issues as string[] | null) ?? []), ...((mode?.reasons as string[] | null) ?? [])])],
      mode: (mode?.mode as string | undefined) ?? null,
      checkin: log ? { energy: log.energy ?? null, anxiety: log.anxiety ?? null, inputs: (log.inputs as string[] | null) ?? [], outputs: (log.outputs as string[] | null) ?? [], done: !!log.checked_in_at } : null,
      issue_note: log?.issue_note ?? null,
      scores,
      detail: { load: Math.round(load), steps, steps_from: stepsFrom, inputs: cleanInputs(log?.daily_in), feelings: cleanFeelings(log?.feelings), water_ml: ml, water_goal: waterGoal, sleep_minutes: h?.sleep_minutes ?? null, sleep_score: h?.sleep_score ?? null, readiness: h?.readiness_score ?? null, fun, sessions: mine.length + extra.length },
      macros: macros[i]!,
    };
  });
}
