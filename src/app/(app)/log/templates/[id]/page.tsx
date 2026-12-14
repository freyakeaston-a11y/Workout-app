import Link from "next/link";
import { notFound } from "next/navigation";
import { Play, Target } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { TemplateEditor } from "@/components/template-editor";
import { ShareTemplate } from "@/components/share-template";
import { ArchiveButton } from "@/components/archived-list";
import { colorOf } from "@/lib/colors";
import { kg } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  const [{ data: t }, { data: rows }, { data: follows }] = await Promise.all([
    supabase.from("workout_templates").select("*").eq("id", id).eq("user_id", user.id).single(),
    supabase
      .from("template_exercises")
      .select("id, position, target_sets, target_reps, target_weight_kg, exercises(id, name, goal_weight_kg, goal_reps, goal_note)")
      .eq("template_id", id)
      .order("position"),
    supabase.from("follows").select("follower_id, followee_id").eq("status", "accepted").or(`follower_id.eq.${user.id},followee_id.eq.${user.id}`),
  ]);
  if (!t) notFound();
  const friendIds = [...new Set((follows ?? []).map((f) => (f.follower_id === user.id ? f.followee_id : f.follower_id)))];
  const { data: friends } = friendIds.length ? await supabase.from("profiles").select("id, display_name, username").in("id", friendIds).order("display_name") : { data: [] };
  const exercises = (rows ?? []).map((r) => ({
    id: r.id,
    sets: r.target_sets,
    reps: r.target_reps,
    weight: r.target_weight_kg == null ? null : Number(r.target_weight_kg),
    exercise: r.exercises as unknown as { id: string; name: string; goal_weight_kg: number | null; goal_reps: number | null; goal_note: string | null },
  }));

  // Best set ever per exercise, for "PR" and goal progress.
  const exIds = exercises.map((e) => e.exercise.id);
  const { data: best } = exIds.length
    ? await supabase.from("workout_sets").select("exercise_id, weight_kg").in("exercise_id", exIds).eq("user_id", user.id)
    : { data: [] };
  const pr = new Map<string, number>();
  for (const b of best ?? []) pr.set(b.exercise_id, Math.max(pr.get(b.exercise_id) ?? 0, Number(b.weight_kg)));

  return (
    <div>
      <PageHeader title={t.name} back="/me/saved" right={<ArchiveButton kind="workout" id={t.id} archived={!!t.archived_at} />} />
      <div className="space-y-5 px-4">
        {t.archived_at && <p className="rounded-lg bg-raised px-4 py-3 text-[14px] text-mute">Archived. It&apos;s hidden from the Log tab; exercise history is kept. Restore it to use it again.</p>}
        <Link href={`/log/workout?template=${t.id}`} className="btn btn-primary w-full text-[17px]" style={{ background: colorOf(t.color) }}>
          <Play size={18} fill="currentColor" /> Start {t.name}
        </Link>

        <section className="space-y-2">
          {exercises.length === 0 && <p className="card p-5 text-center text-[15px] text-mute">Add the exercises you do in this workout below.</p>}
          {exercises.map((e) => {
            const best = pr.get(e.exercise.id);
            const goal = e.exercise.goal_weight_kg != null ? Number(e.exercise.goal_weight_kg) : null;
            const pct = goal && best ? Math.min(100, (best / goal) * 100) : null;
            return (
              <Link key={e.id} href={`/exercise/${e.exercise.id}`} className="card block p-4 active:scale-[0.99]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-[16px] font-semibold">{e.exercise.name}</div>
                    <div className="tabular mt-0.5 text-[13px] text-mute">
                      {e.sets} × {e.reps}
                      {e.weight ? ` @ ${kg(e.weight)}` : ""}
                      {best ? ` · Best ${kg(best)}` : ""}
                    </div>
                  </div>
                  {goal != null || e.exercise.goal_reps != null ? (
                    <span className="flex shrink-0 items-center gap-1 rounded-full bg-accent/12 px-2.5 py-1 text-[12px] font-semibold text-accent">
                      <Target size={13} />
                      {goal != null ? kg(goal) : ""}
                      {e.exercise.goal_reps != null ? ` × ${e.exercise.goal_reps}` : ""}
                    </span>
                  ) : (
                    <span className="shrink-0 text-[12px] text-mute">Set goal</span>
                  )}
                </div>
                {pct != null && (
                  <div className="mt-3 h-1.5 rounded-full bg-raised">
                    <div className="h-1.5 rounded-full bg-accent" style={{ width: `${pct}%` }} />
                  </div>
                )}
              </Link>
            );
          })}
        </section>

        {exercises.length > 0 && <ShareTemplate templateId={t.id} friends={friends ?? []} />}

        <TemplateEditor templateId={t.id} name={t.name} color={t.color} items={exercises.map((e) => ({ id: e.id, name: e.exercise.name, sets: e.sets, reps: e.reps, weight: e.weight }))} />
      </div>
    </div>
  );
}
