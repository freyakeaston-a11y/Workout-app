"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Target, TrendingUp, X } from "lucide-react";
import { saveWorkout } from "@/app/actions/log";
import { ensureExercise } from "@/app/actions/plan";
import { PrivacyToggle } from "@/components/form-bits";
import { duration, kg } from "@/lib/format";

type SetInput = { reps: string; weight: string; done: boolean };
export type SessionExercise = {
  exercise_id: string;
  name: string;
  goal: { weight: number | null; reps: number | null } | null;
  last: { reps: number; weight: number }[] | null;
  sets: SetInput[];
};

export function WorkoutSession({ title, templateId, initial }: { title: string; templateId: string | null; initial: SessionExercise[] }) {
  const router = useRouter();
  const [exercises, setExercises] = useState(initial);
  const [name, setName] = useState(title);
  const [notes, setNotes] = useState("");
  const [isPrivate, setPrivate] = useState(false);
  const [newEx, setNewEx] = useState("");
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ id: string; levelUps: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const update = (ei: number, si: number, patch: Partial<SetInput>) =>
    setExercises((xs) => xs.map((x, i) => (i !== ei ? x : { ...x, sets: x.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) })));

  const addSet = (ei: number) =>
    setExercises((xs) => xs.map((x, i) => (i !== ei ? x : { ...x, sets: [...x.sets, { ...(x.sets.at(-1) ?? { reps: "10", weight: "" }), done: false }] })));

  const removeSet = (ei: number, si: number) => setExercises((xs) => xs.map((x, i) => (i !== ei ? x : { ...x, sets: x.sets.filter((_, j) => j !== si) })));

  const doneSets = exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);

  if (result) {
    return (
      <div className="space-y-4 px-4 pt-6 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-accent text-accent-ink">
          <Check size={40} strokeWidth={3} />
        </div>
        <h2 className="font-display text-[28px] font-bold">Nice work</h2>
        {result.levelUps.length > 0 ? (
          <ul className="space-y-2 text-left">
            {result.levelUps.map((l) => (
              <li key={l} className="flex items-center gap-2 rounded-2xl bg-accent/12 px-4 py-3 font-medium text-accent">
                <TrendingUp size={18} /> {l}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-mute">Logged and shared{isPrivate ? " (only you can see it)" : " with your friends"}.</p>
        )}
        <button className="btn btn-primary w-full" onClick={() => router.push(`/activity/${result.id}`)}>See post</button>
      </div>
    );
  }

  return (
    <div className="space-y-4 px-4 pb-6">
      <div className="card flex items-center justify-between px-4 py-3">
        <div>
          <div className="text-[11px] text-mute">Time</div>
          <div className="font-display tabular text-[24px] font-bold">{duration((now - started) / 1000)}</div>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-mute">Sets done</div>
          <div className="font-display tabular text-[24px] font-bold">{doneSets}</div>
        </div>
      </div>

      {exercises.map((ex, ei) => (
        <section key={ex.exercise_id + ei} className="card p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-[19px] font-bold">{ex.name}</h3>
            {ex.goal && (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-accent/12 px-2.5 py-1 text-[12px] font-semibold text-accent">
                <Target size={13} /> {ex.goal.weight != null ? kg(ex.goal.weight) : ""}
                {ex.goal.reps != null ? ` × ${ex.goal.reps}` : ""}
              </span>
            )}
          </div>
          {ex.last && <p className="tabular mt-0.5 text-[13px] text-mute">Last time: {ex.last.map((s) => `${s.reps}×${s.weight}`).join(", ")} kg</p>}

          <div className="mt-3 grid grid-cols-[28px_1fr_1fr_44px_28px] items-center gap-2 text-[11px] text-mute">
            <span>Set</span>
            <span>kg</span>
            <span>Reps</span>
            <span />
            <span />
          </div>
          {ex.sets.map((s, si) => (
            <div key={si} className="mt-2 grid grid-cols-[28px_1fr_1fr_44px_28px] items-center gap-2">
              <span className="tabular text-center text-[14px] text-mute">{si + 1}</span>
              <input className={`field tabular text-center ${s.done ? "border-accent/50" : ""}`} inputMode="decimal" value={s.weight} placeholder="0" onChange={(e) => update(ei, si, { weight: e.target.value })} aria-label={`Set ${si + 1} weight`} />
              <input className={`field tabular text-center ${s.done ? "border-accent/50" : ""}`} inputMode="numeric" value={s.reps} placeholder="0" onChange={(e) => update(ei, si, { reps: e.target.value })} aria-label={`Set ${si + 1} reps`} />
              <button
                type="button"
                aria-label={s.done ? "Mark not done" : "Mark done"}
                aria-pressed={s.done}
                onClick={() => update(ei, si, { done: !s.done })}
                className={`flex h-11 w-11 items-center justify-center rounded-xl transition ${s.done ? "bg-accent text-accent-ink" : "bg-raised text-mute"}`}
              >
                <Check size={20} strokeWidth={3} />
              </button>
              <button type="button" aria-label="Remove set" onClick={() => removeSet(ei, si)} className="text-mute">
                <X size={16} className="mx-auto" />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => addSet(ei)} className="mt-3 flex h-10 w-full items-center justify-center gap-1 rounded-xl bg-raised text-[14px] font-semibold text-mute">
            <Plus size={16} /> Add set
          </button>
        </section>
      ))}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = newEx.trim();
          if (!n) return;
          setNewEx("");
          start(async () => {
            const id = await ensureExercise(n);
            setExercises((xs) => [...xs, { exercise_id: id, name: n, goal: null, last: null, sets: [{ reps: "10", weight: "", done: false }] }]);
          });
        }}
      >
        <input className="field flex-1" placeholder="Add an exercise" value={newEx} onChange={(e) => setNewEx(e.target.value)} />
        <button className="btn btn-ghost" disabled={!newEx.trim() || pending}>Add</button>
      </form>

      <div className="card space-y-3 p-4">
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Title" />
        <textarea className="field min-h-20" placeholder="How did it feel?" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <PrivacyToggle value={isPrivate} onChange={setPrivate} />
      </div>

      {error && <p className="rounded-xl bg-danger/15 px-4 py-3 text-[14px] text-danger">{error}</p>}

      <button
        className="btn btn-primary w-full text-[17px]"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            // Ticked sets count; if none are ticked, every set with reps counts.
            const anyDone = exercises.some((e) => e.sets.some((s) => s.done));
            const payload = exercises
              .map((e) => ({
                exercise_id: e.exercise_id,
                name: e.name,
                sets: e.sets
                  .filter((s) => (anyDone ? s.done : true))
                  .map((s) => ({ reps: Number(s.reps) || 0, weight_kg: Number(s.weight.replace(",", ".")) || 0 }))
                  .filter((s) => s.reps > 0),
              }))
              .filter((e) => e.sets.length);
            if (!payload.length) return setError("Add at least one set with reps.");
            try {
              const r = await saveWorkout({
                title: name || title,
                notes,
                is_private: isPrivate,
                template_id: templateId,
                duration_min: Math.round((Date.now() - started) / 60000),
                exercises: payload,
              });
              if ("error" in r) return setError(r.error);
              setResult(r);
            } catch (err) {
              setError((err as Error).message);
            }
          })
        }
      >
        {pending ? "Saving…" : "Finish workout"}
      </button>
    </div>
  );
}
