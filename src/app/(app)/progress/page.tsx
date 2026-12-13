import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { ProgressChart } from "@/components/progress-chart";
import { MUSCLE_GROUPS, exerciseScore, groupTimeline, guessMuscle, sessionStrength, type ExerciseSeries, type MuscleGroup } from "@/lib/muscles";

export const dynamic = "force-dynamic";

function ScoreBadge({ score }: { score: number | null }) {
  if (score == null) return <span className="text-[12px] text-mute">Needs 2 sessions</span>;
  const d = score - 100;
  const color = d > 0 ? "var(--color-accent)" : d < 0 ? "var(--color-danger)" : "var(--color-mute)";
  return (
    <span className="tabular text-right">
      <span className="font-display block text-[22px] leading-none font-bold" style={{ color }}>{score}</span>
      <span className="text-[11px] text-mute">{d > 0 ? `+${d}%` : d < 0 ? `${d}%` : "level"}</span>
    </span>
  );
}

export default async function ProgressPage() {
  const { supabase, user } = await requireUser();
  const [{ data: exercises }, { data: sets }] = await Promise.all([
    supabase.from("exercises").select("*").eq("user_id", user.id),
    supabase.from("workout_sets").select("exercise_id, activity_id, reps, weight_kg, feel, activities(performed_at)").eq("user_id", user.id).limit(5000),
  ]);

  const series: (ExerciseSeries & { top: number[]; lastFeel: string | null })[] = (exercises ?? [])
    .map((e) => {
      const mine = (sets ?? []).filter((s) => s.exercise_id === e.id);
      const byAct = new Map<string, { when: string; sets: { reps: number; weight: number }[]; feel: string | null }>();
      for (const s of mine) {
        const when = (s.activities as unknown as { performed_at: string } | null)?.performed_at ?? "";
        const cur = byAct.get(s.activity_id) ?? { when, sets: [], feel: null };
        cur.sets.push({ reps: s.reps, weight: Number(s.weight_kg) });
        cur.feel ??= s.feel;
        byAct.set(s.activity_id, cur);
      }
      const sessions = [...byAct.values()].sort((a, b) => a.when.localeCompare(b.when));
      return {
        exercise_id: e.id as string,
        name: e.name as string,
        group: ((e as { muscle_group?: string }).muscle_group as MuscleGroup) || guessMuscle(e.name),
        points: sessions.map((s) => ({ when: s.when, value: sessionStrength(s.sets) })),
        top: sessions.map((s) => Math.max(...s.sets.map((x) => x.weight))),
        lastFeel: sessions.at(-1)?.feel ?? null,
      };
    })
    .filter((s) => s.points.length > 0);

  const groups = MUSCLE_GROUPS.map((g) => {
    const list = series.filter((s) => s.group === g);
    const scores = list.map((s) => exerciseScore(s.points)).filter((x): x is number => x != null);
    return { group: g, list, score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null, timeline: groupTimeline(list) };
  }).filter((g) => g.list.length);

  return (
    <div>
      <PageHeader title="Progress" back="/log" />
      <div className="space-y-5 px-4 pb-8">
        <p className="text-[13px] text-mute">
          <b className="text-ink">Load score</b>: 100 is where you started on each exercise. Higher means you&apos;re lifting more (by estimated one-rep max, your last two sessions against your first two). Each group averages its exercises.
        </p>

        {groups.length === 0 && <p className="card p-5 text-center text-mute">Save a workout to start tracking progress.</p>}

        {groups.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {groups.map((g) => (
              <a key={g.group} href={`#${g.group}`} className="card p-3">
                <div className="truncate text-[12px] text-mute">{g.group}</div>
                <div className="font-display tabular text-[22px] font-bold" style={{ color: g.score == null ? "var(--color-mute)" : g.score > 100 ? "var(--color-accent)" : g.score < 100 ? "var(--color-danger)" : "var(--color-ink)" }}>
                  {g.score ?? "–"}
                </div>
              </a>
            ))}
          </div>
        )}

        {groups.map((g) => (
          <section key={g.group} id={g.group} className="scroll-mt-20 space-y-2">
            <div className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-[19px] font-bold">{g.group}</h2>
                  <div className="text-[12px] text-mute">{g.list.length} exercise{g.list.length === 1 ? "" : "s"} · load score</div>
                </div>
                <ScoreBadge score={g.score} />
              </div>
              {g.timeline.length > 1 && (
                <div className="mt-3">
                  <ProgressChart points={g.timeline} goal={100} goalLabel="Start" unit="score" height={120} />
                </div>
              )}
            </div>
            <ul className="card divide-y divide-line">
              {g.list.map((s) => {
                const score = exerciseScore(s.points);
                const first = s.top[0] ?? 0;
                const latest = s.top.at(-1) ?? 0;
                return (
                  <li key={s.exercise_id}>
                    <Link href={`/exercise/${s.exercise_id}`} className="flex items-center gap-3 px-4 py-3 active:bg-raised">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px]">{s.name}</div>
                        <div className="tabular text-[12px] text-mute">
                          {s.points.length} session{s.points.length === 1 ? "" : "s"}
                          {latest > 0 ? ` · ${first}kg → ${latest}kg` : ""}
                          {s.lastFeel ? ` · last felt ${s.lastFeel}` : ""}
                        </div>
                      </div>
                      <span className="tabular w-10 text-right text-[15px] font-semibold" style={{ color: score == null ? "var(--color-mute)" : score > 100 ? "var(--color-accent)" : score < 100 ? "var(--color-danger)" : undefined }}>
                        {score ?? "–"}
                      </span>
                      <ChevronRight size={16} className="text-mute" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
