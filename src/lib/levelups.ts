import "server-only";
import { defaultEquipment } from "@/lib/equipment";
import type { SupabaseClient } from "@supabase/supabase-js";
import { duration, kg } from "@/lib/format";
import type { LevelUp } from "@/lib/types";

type NewLevelUp = Omit<LevelUp, "id" | "activity_id">;

/** Compares a new strength session with everything logged before it. First-ever logs don't count as level-ups. */
export async function workoutLevelUps(
  supabase: SupabaseClient,
  userId: string,
  activityId: string,
  sets: { exercise_id: string; exercise_name: string; reps: number; weight_kg: number; equipment?: string | null }[],
): Promise<NewLevelUp[]> {
  const ids = [...new Set(sets.map((s) => s.exercise_id))];
  if (!ids.length) return [];
  const q = (cols: string) => supabase.from("workout_sets").select(cols).eq("user_id", userId).in("exercise_id", ids).neq("activity_id", activityId);
  const first = await q("exercise_id, reps, weight_kg, equipment");
  const prior = ((first.error ? (await q("exercise_id, reps, weight_kg")).data : first.data) ?? []) as unknown as { exercise_id: string; reps: number; weight_kg: number; equipment?: string | null }[];
  const out: NewLevelUp[] = [];
  for (const id of ids) {
    const mine = sets.filter((s) => s.exercise_id === id && s.reps > 0);
    const name = mine[0]?.exercise_name ?? "";
    // Barbell and dumbbell records are kept apart: 24kg dumbbells aren't a drop from a 60kg bar.
    const eqOf = (e: string | null | undefined) => e ?? defaultEquipment(name);
    const used = eqOf(mine[0]?.equipment);
    const before = prior.filter((p) => p.exercise_id === id && eqOf(p.equipment) === used);
    if (!mine.length || !before.length) continue;
    const best = Math.max(...mine.map((s) => s.weight_kg));
    const prevBest = Math.max(...before.map((p) => Number(p.weight_kg)));
    if (best > prevBest) {
      out.push({ kind: "heaviest_weight", label: `${name}: heaviest ever, ${kg(best)}`, value: best, previous: prevBest });
      continue;
    }
    // Most reps at a weight they've lifted before.
    let found: NewLevelUp | null = null;
    for (const s of mine) {
      const atWeight = before.filter((p) => Number(p.weight_kg) === s.weight_kg);
      if (!atWeight.length) continue;
      const prevReps = Math.max(...atWeight.map((p) => p.reps));
      if (s.reps > prevReps && (!found || s.reps - prevReps > found.value - (found.previous ?? 0))) {
        found = { kind: "most_reps", label: `${name}: ${s.reps} reps at ${kg(s.weight_kg)} (was ${prevReps})`, value: s.reps, previous: prevReps };
      }
    }
    if (found) out.push(found);
  }
  return out;
}

/** Fastest pace and longest distance for runs (per km) and swims (per 100 m). */
export async function enduranceLevelUps(
  supabase: SupabaseClient,
  userId: string,
  activityId: string,
  type: "run" | "swim",
  distanceKm: number,
  seconds: number,
): Promise<NewLevelUp[]> {
  if (!distanceKm || !seconds) return [];
  const { data: prior } = await supabase
    .from("activities")
    .select("data")
    .eq("user_id", userId)
    .eq("type", type)
    .neq("id", activityId);
  const past = (prior ?? [])
    .map((r) => {
      const d = r.data as Record<string, number>;
      const km = type === "run" ? Number(d.distance_km) : (Number(d.pool_length_m) * Number(d.lengths)) / 1000;
      return { km, s: Number(d.duration_s) };
    })
    .filter((p) => p.km > 0 && p.s > 0);
  if (!past.length) return [];
  const out: NewLevelUp[] = [];
  const unit = type === "run" ? 1 : 0.1; // per km or per 100 m
  const unitLabel = type === "run" ? "/km" : "/100m";
  const pace = seconds / (distanceKm / unit);
  const minKm = type === "run" ? 1 : 0.1;
  const comparable = past.filter((p) => p.km >= minKm);
  if (distanceKm >= minKm && comparable.length) {
    const prevBest = Math.min(...comparable.map((p) => p.s / (p.km / unit)));
    if (pace < prevBest) {
      out.push({ kind: "fastest_pace", label: `Fastest ${type} pace: ${duration(pace)} ${unitLabel}`, value: pace, previous: prevBest });
    }
  }
  const prevLongest = Math.max(...past.map((p) => p.km));
  if (distanceKm > prevLongest) {
    const label = type === "run" ? `${distanceKm.toFixed(2)} km` : `${Math.round(distanceKm * 1000)} m`;
    out.push({ kind: "longest_distance", label: `Longest ${type} yet: ${label}`, value: distanceKm, previous: prevLongest });
  }
  return out;
}
