import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { GoalForm } from "@/components/goal-form";
import { ProgressChart } from "@/components/progress-chart";
import { kg } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ExercisePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  const { data: ex } = await supabase.from("exercises").select("*").eq("id", id).single();
  if (!ex) notFound();
  const mine = ex.user_id === user.id;

  const { data: sets } = await supabase.from("workout_sets").select("activity_id, reps, weight_kg, set_number").eq("exercise_id", id).order("set_number");
  const actIds = [...new Set((sets ?? []).map((s) => s.activity_id))];
  const { data: acts } = actIds.length ? await supabase.from("activities").select("id, performed_at, title").in("id", actIds) : { data: [] };
  const sessions = (acts ?? [])
    .map((a) => {
      const ss = (sets ?? []).filter((s) => s.activity_id === a.id).map((s) => ({ reps: s.reps, weight: Number(s.weight_kg) }));
      const best = Math.max(...ss.map((s) => s.weight));
      const est1rm = Math.max(...ss.map((s) => s.weight * (1 + s.reps / 30)));
      return { id: a.id, when: a.performed_at as string, title: a.title as string, sets: ss, best, est1rm };
    })
    .sort((a, b) => b.when.localeCompare(a.when));
  const allTimeBest = sessions.length ? Math.max(...sessions.map((s) => s.best)) : null;
  const goalW = ex.goal_weight_kg == null ? null : Number(ex.goal_weight_kg);

  return (
    <div>
      <PageHeader title={ex.name} back="/log" />
      <div className="space-y-4 px-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="card p-3"><div className="text-[11px] text-mute">Best</div><div className="font-display tabular text-[20px] font-bold">{allTimeBest != null ? kg(allTimeBest) : "–"}</div></div>
          <div className="card p-3"><div className="text-[11px] text-mute">Goal</div><div className="font-display tabular text-[20px] font-bold text-accent">{goalW != null ? kg(goalW) : ex.goal_reps ? `${ex.goal_reps} reps` : "–"}</div></div>
          <div className="card p-3"><div className="text-[11px] text-mute">Sessions</div><div className="font-display tabular text-[20px] font-bold">{sessions.length}</div></div>
        </div>

        {sessions.length > 1 ? (
          <div className="card p-4">
            <div className="mb-2 text-[13px] font-semibold text-mute">Heaviest set per session</div>
            <ProgressChart points={[...sessions].reverse().map((s) => ({ t: s.when, v: s.best }))} goal={goalW} unit="kg" />
          </div>
        ) : (
          <p className="card p-4 text-[14px] text-mute">Your progress chart appears after two sessions.</p>
        )}

        {mine && <GoalForm id={ex.id} weight={goalW} reps={ex.goal_reps} note={ex.goal_note ?? ""} />}
        {ex.goal_note && !mine && <p className="card p-4 text-[15px]">Goal: {ex.goal_note}</p>}

        <section className="card p-4">
          <h3 className="mb-2 text-[13px] font-semibold text-mute">History</h3>
          {sessions.length === 0 && <p className="text-[15px] text-mute">No sets logged yet.</p>}
          <ul className="divide-y divide-line">
            {sessions.map((s) => (
              <li key={s.id} className="py-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold">{new Date(s.when).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
                  <span className="tabular text-[13px] text-mute">est. 1RM {kg(s.est1rm)}</span>
                </div>
                <div className="tabular mt-1 text-[14px] text-ink/80">{s.sets.map((x) => `${x.reps} × ${x.weight}`).join("  ·  ")} kg</div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
