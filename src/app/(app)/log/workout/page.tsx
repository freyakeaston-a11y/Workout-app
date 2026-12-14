import Link from "next/link";
import { Pencil } from "lucide-react";
import { after } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { startsPrivate } from "@/lib/autopost";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncHealth } from "@/lib/athletedata";
import { viewerClock } from "@/lib/time";
import { PageHeader } from "@/components/page-header";
import { WorkoutSession, type SessionExercise } from "@/components/workout-session";
import { suggestNext } from "@/lib/suggest";
import { ShareTemplate } from "@/components/share-template";
import { friendsOf } from "@/lib/friends";
import type { Feel } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function WorkoutPage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { template } = await searchParams;
  const { supabase, user } = await requireUser();
  const [{ data: templates }, { data: t }, { data: rows }] = await Promise.all([
    supabase.from("workout_templates").select("id, name, eyebrow, position, created_at").eq("user_id", user.id).is("archived_at", null).order("position").order("created_at"),
    template ? supabase.from("workout_templates").select("id, name").eq("id", template).eq("user_id", user.id).maybeSingle() : Promise.resolve({ data: null }),
    template
      ? supabase
          .from("template_exercises")
          .select("target_sets, target_reps, target_text, ref_text, target_weight_kg, exercises(id, name, goal_weight_kg, goal_reps)")
          .eq("template_id", template)
          .order("position")
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const title = t?.name ?? "Workout";

  // Today's workouts from Oura / Apple Watch, to take the time from (refreshed in the background).
  const { startOfDay } = await viewerClock();
  const [{ data: device }, { data: integ }, friends] = await Promise.all([
    supabase.from("device_workouts").select("*").eq("user_id", user.id).gte("started_at", new Date(startOfDay.getTime() - 6 * 3600000).toISOString()).order("started_at", { ascending: false }),
    createAdminClient().from("integrations").select("last_synced_at, state").eq("user_id", user.id).eq("provider", "athletedata").maybeSingle(),
    t ? friendsOf(supabase, user.id) : Promise.resolve([]),
  ]);
  const connected = !!(integ?.state as { tokens?: unknown } | null)?.tokens;
  if (connected && (!integ?.last_synced_at || Date.now() - new Date(integ.last_synced_at).getTime() > 30 * 60000)) {
    after(() => syncHealth(user.id, 2).then(() => undefined).catch(() => undefined));
  }

  let exercises: SessionExercise[] = (t ? rows ?? [] : []).map((r) => {
    const e = r.exercises as unknown as { id: string; name: string; goal_weight_kg: number | null; goal_reps: number | null };
    return {
      exercise_id: e.id,
      name: e.name,
      target: r.target_text ?? `${r.target_sets} x ${r.target_reps}`,
      ref: r.ref_text ?? (r.target_weight_kg != null ? `${Number(r.target_weight_kg)}kg` : null),
      goal: e.goal_weight_kg != null || e.goal_reps != null ? { weight: e.goal_weight_kg == null ? null : Number(e.goal_weight_kg), reps: e.goal_reps } : null,
      last: null,
      suggestion: null,
      // No history yet: start from the plan's reps and starting weight.
      sets: Array.from({ length: r.target_sets }, () => ({ reps: String(r.target_reps), weight: r.target_weight_kg != null ? String(Number(r.target_weight_kg)) : "", done: false })),
    };
  });

  // Last session for each exercise: shown as hints, with a suggestion for this time.
  const ids = exercises.map((e) => e.exercise_id);
  if (ids.length) {
    const { data: sets } = await supabase
      .from("workout_sets")
      .select("activity_id, exercise_id, reps, weight_kg, set_number, feel, activities(performed_at)")
      .eq("user_id", user.id)
      .in("exercise_id", ids)
      .order("set_number")
      .limit(2000);
    const lastByEx = new Map<string, { when: string; feel: Feel | null; sets: { reps: number; weight: number }[] }>();
    for (const s of sets ?? []) {
      const when = (s.activities as unknown as { performed_at: string } | null)?.performed_at ?? "";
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
      const suggestion = suggestNext(last);
      // Prefill every set with the suggestion: change anything you like, or just tap Done.
      const addRep = last.feel === "doable" ? 1 : 0;
      const sets = e.sets.map((_, i) => {
        const prev = last.sets[Math.min(i, last.sets.length - 1)]!;
        const weight = suggestion?.weight ?? prev.weight;
        return { weight: weight > 0 ? String(weight) : "", reps: String(prev.reps + addRep), done: false };
      });
      return { ...e, last, suggestion, sets };
    });
  }

  return (
    <div>
      <PageHeader
        title={title}
        back="/log"
        right={t ? <Link href={`/log/templates/${t.id}`} aria-label="Edit workout" className="flex h-10 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-semibold text-mute"><Pencil size={14} /> Edit</Link> : null}
      />
      <WorkoutSession
        defaultPrivate={await startsPrivate(supabase, user.id, "workout")}
        key={template ?? "free"}
        title={title}
        templateId={t?.id ?? null}
        initial={exercises}
        days={(templates ?? []).map((x) => ({ id: x.id, name: x.name, eyebrow: x.eyebrow }))}
        device={(device ?? []).map((d) => ({ started_at: d.started_at, ended_at: d.ended_at, activity: d.activity, kcal: d.kcal, avg_hr: d.avg_hr, source: d.source }))}
        connected={connected}
      />
      {t && exercises.length > 0 && (
        <div className="px-4 pb-6">
          <ShareTemplate templateId={t.id} friends={friends} />
        </div>
      )}
    </div>
  );
}
