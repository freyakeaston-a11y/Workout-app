import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { WorkoutSession, type SessionExercise } from "@/components/workout-session";
import { suggestNext } from "@/lib/suggest";
import type { Feel } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function WorkoutPage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { template } = await searchParams;
  const { supabase, user } = await requireUser();
  let title = "Workout";
  let exercises: SessionExercise[] = [];

  if (template) {
    const { data: t } = await supabase.from("workout_templates").select("id, name").eq("id", template).eq("user_id", user.id).single();
    if (t) {
      title = t.name;
      const { data: rows } = await supabase
        .from("template_exercises")
        .select("target_sets, target_reps, target_weight_kg, exercises(id, name, goal_weight_kg, goal_reps)")
        .eq("template_id", t.id)
        .order("position");
      exercises = (rows ?? []).map((r) => {
        const e = r.exercises as unknown as { id: string; name: string; goal_weight_kg: number | null; goal_reps: number | null };
        return {
          exercise_id: e.id,
          name: e.name,
          goal: e.goal_weight_kg != null || e.goal_reps != null ? { weight: e.goal_weight_kg == null ? null : Number(e.goal_weight_kg), reps: e.goal_reps } : null,
          last: null,
          targetReps: r.target_reps,
          suggestion: null,
          sets: Array.from({ length: r.target_sets }, () => ({ reps: String(r.target_reps), weight: r.target_weight_kg == null ? "" : String(Number(r.target_weight_kg)), done: false })),
        };
      });
    }
  }

  // What they did last time for each exercise, shown as a hint and used to prefill weights.
  const ids = exercises.map((e) => e.exercise_id);
  if (ids.length) {
    const { data: recent } = await supabase
      .from("activities")
      .select("id, performed_at")
      .eq("user_id", user.id)
      .eq("type", "workout")
      .order("performed_at", { ascending: false })
      .limit(60);
    const whenById = new Map((recent ?? []).map((a) => [a.id, a.performed_at as string]));
    const { data: sets } = whenById.size
      ? await supabase.from("workout_sets").select("activity_id, exercise_id, reps, weight_kg, set_number, feel").in("activity_id", [...whenById.keys()]).in("exercise_id", ids).order("set_number")
      : { data: [] };
    const lastByEx = new Map<string, { when: string; feel: Feel | null; sets: { reps: number; weight: number }[] }>();
    for (const s of sets ?? []) {
      const when = whenById.get(s.activity_id) ?? "";
      const cur = lastByEx.get(s.exercise_id);
      if (!cur || cur.when < when) lastByEx.set(s.exercise_id, { when, feel: (s.feel as Feel) ?? null, sets: [{ reps: s.reps, weight: Number(s.weight_kg) }] });
      else if (cur.when === when) {
        cur.sets.push({ reps: s.reps, weight: Number(s.weight_kg) });
        cur.feel ??= (s.feel as Feel) ?? null;
      }
    }
    exercises = exercises.map((e) => {
      const last = lastByEx.get(e.exercise_id);
      if (!last) return e;
      const suggestion = suggestNext(last, e.targetReps);
      return {
        ...e,
        last,
        suggestion,
        // Prefill with the suggestion, so the session starts from "what to do differently".
        sets: e.sets.map((s, i) => ({
          ...s,
          weight: suggestion.weight != null ? String(suggestion.weight) : String(last.sets[Math.min(i, last.sets.length - 1)]?.weight ?? s.weight),
          reps: suggestion.reps != null ? String(suggestion.reps) : s.reps,
        })),
      };
    });
  }

  return (
    <div>
      <PageHeader title={title} back={template ? `/log/templates/${template}` : "/log"} />
      <WorkoutSession title={title} templateId={template ?? null} initial={exercises} />
    </div>
  );
}
