import type { DayScores } from "@/lib/scores";
import { guessMuscle, sessionStrength } from "@/lib/muscles";

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Food over a period: averages vs targets, macro split, what you eat, and what your on-target days have in common. */
export function foodStats(days: DayScores[]) {
  const logged = days.filter((d) => d.macros.meals.length || d.macros.override);
  const targets = days[days.length - 1]?.macros.targets ?? { kcal: null, protein_g: null, carbs_g: null, fat_g: null, fibre_g: null };
  const keys = ["kcal", "protein_g", "carbs_g", "fat_g", "fibre_g"] as const;
  const averages = keys.map((k) => {
    const v = mean(logged.map((d) => d.macros.totals[k]));
    const t = targets[k];
    return { key: k, avg: v == null ? null : Math.round(v), target: t, pct: v != null && t ? Math.round((100 * v) / t) : null };
  });
  const p = mean(logged.map((d) => d.macros.totals.protein_g)) ?? 0;
  const c = mean(logged.map((d) => d.macros.totals.carbs_g)) ?? 0;
  const f = mean(logged.map((d) => d.macros.totals.fat_g)) ?? 0;
  const kcalFrom = p * 4 + c * 4 + f * 9;
  const split = kcalFrom ? { protein: Math.round((400 * p) / kcalFrom), carbs: Math.round((400 * c) / kcalFrom), fat: Math.round((900 * f) / kcalFrom) } : null;

  type Food = { title: string; n: number; kcal: number; protein: number; fibre: number; hitDays: number };
  const foods = new Map<string, Food>();
  for (const d of logged) {
    for (const m of d.macros.meals) {
      const k = m.title.trim().toLowerCase();
      const cur = foods.get(k) ?? { title: m.title, n: 0, kcal: 0, protein: 0, fibre: 0, hitDays: 0 };
      foods.set(k, { ...cur, n: cur.n + 1, kcal: cur.kcal + m.kcal, protein: cur.protein + m.protein_g, fibre: cur.fibre + (m.fibre_g ?? 0), hitDays: cur.hitDays + (d.macros.hit ? 1 : 0) });
    }
  }
  const list = [...foods.values()].map((x) => ({ ...x, kcal: Math.round(x.kcal / x.n), protein: Math.round(x.protein / x.n), fibre: Math.round(x.fibre / x.n) }));
  const most = [...list].sort((a, b) => b.n - a.n).slice(0, 8);
  const protein = list.filter((x) => x.n >= 2 && x.kcal > 0).sort((a, b) => b.protein / b.kcal - a.protein / a.kcal).slice(0, 5);
  const fibre = list.filter((x) => x.n >= 2).sort((a, b) => b.fibre - a.fibre).filter((x) => x.fibre > 0).slice(0, 5);
  const hitRate = logged.length ? logged.filter((d) => d.macros.hit).length / logged.length : 0;
  // Foods that turn up on on-target days much more than average.
  const onTarget = list.filter((x) => x.n >= 3 && x.hitDays / x.n >= hitRate + 0.25).sort((a, b) => b.hitDays / b.n - a.hitDays / a.n).slice(0, 4);
  const offTarget = list.filter((x) => x.n >= 3 && hitRate > 0 && x.hitDays / x.n <= hitRate - 0.25).slice(0, 4);
  const byWeekday = WEEKDAYS.map((label, i) => {
    const ds = logged.filter((d) => (new Date(d.day + "T12:00:00Z").getUTCDay() + 6) % 7 === i);
    const v = mean(ds.map((d) => d.macros.totals.kcal));
    return { label, kcal: v == null ? null : Math.round(v) };
  });
  return { logged: logged.length, days: days.length, hits: logged.filter((d) => d.macros.hit).length, averages, split, most, protein, fibre, onTarget, offTarget, byWeekday, targets };
}

export type SetRow = { reps: number; weight_kg: number; activity_id: string; performed_at: string; exercise_id: string; name: string; muscle_group: string | null };

/** Lifting over a period: per exercise progress and weekly sets per muscle group. */
export function exerciseStats(rows: SetRow[], weeks: number) {
  const byEx = new Map<string, { id: string; name: string; group: string; sessions: Map<string, { at: string; sets: { reps: number; weight: number }[] }>; volume: number }>();
  for (const r of rows) {
    const cur = byEx.get(r.exercise_id) ?? { id: r.exercise_id, name: r.name, group: r.muscle_group || guessMuscle(r.name), sessions: new Map(), volume: 0 };
    const s = cur.sessions.get(r.activity_id) ?? { at: r.performed_at, sets: [] };
    s.sets.push({ reps: r.reps, weight: Number(r.weight_kg) });
    cur.sessions.set(r.activity_id, s);
    cur.volume += r.reps * Number(r.weight_kg);
    byEx.set(r.exercise_id, cur);
  }
  const exercises = [...byEx.values()]
    .map((e) => {
      const sessions = [...e.sessions.values()].sort((a, b) => a.at.localeCompare(b.at));
      const strength = sessions.map((s) => sessionStrength(s.sets));
      const firstTwo = mean(strength.slice(0, 2)) ?? 0;
      const lastTwo = mean(strength.slice(-2)) ?? 0;
      const weighted = sessions.some((s) => s.sets.some((x) => x.weight > 0));
      return {
        id: e.id,
        name: e.name,
        group: e.group,
        sessions: sessions.length,
        best: Math.round(Math.max(0, ...strength) * 10) / 10,
        change: sessions.length >= 3 && firstTwo > 0 ? Math.round((100 * (lastTwo - firstTwo)) / firstTwo) : null,
        trend: strength.map((v) => Math.round(v * 10) / 10),
        weighted,
        volume: Math.round(e.volume),
      };
    })
    .sort((a, b) => b.sessions - a.sessions);
  const groups = new Map<string, number>();
  for (const r of rows) {
    const g = r.muscle_group || guessMuscle(r.name);
    groups.set(g, (groups.get(g) ?? 0) + 1);
  }
  const perWeek = [...groups.entries()].map(([group, sets]) => ({ group, sets: Math.round((10 * sets) / Math.max(1, weeks)) / 10 })).sort((a, b) => b.sets - a.sets);
  const sessionCount = new Set(rows.map((r) => r.activity_id)).size;
  return { exercises, perWeek, sessionCount, improving: exercises.filter((e) => (e.change ?? 0) > 2).length, stalled: exercises.filter((e) => e.change != null && e.change <= 0) };
}

/** Weekly averages of a few feelings, for the trend chart. Missing weeks stay missing. */
export function feelingWeeks(days: DayScores[], keys: string[]) {
  const weeks: { start: string; values: Record<string, number | null> }[] = [];
  for (let i = days.length % 7; i + 7 <= days.length; i += 7) {
    const w = days.slice(i, i + 7);
    const values: Record<string, number | null> = {};
    for (const k of keys) {
      const v = mean(w.map((d) => d.detail.feelings[k]).filter((x): x is number => x != null));
      values[k] = v == null ? null : Math.round(v * 10) / 10;
    }
    weeks.push({ start: w[0]!.day, values });
  }
  return weeks;
}
