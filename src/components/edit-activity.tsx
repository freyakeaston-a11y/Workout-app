"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { updateActivity } from "@/app/actions/log";
import { duration, parseDuration } from "@/lib/format";

type SetRow = { exercise_id: string; name: string; reps: number; weight_kg: number; feel: string | null };
type Activity = { id: string; type: string; title: string; notes: string; performed_at: string; data: Record<string, unknown> };

const toLocal = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const SLOTS = ["breakfast", "lunch", "dinner", "snack"];

export function EditActivity({ activity, sets: initialSets }: { activity: Activity; sets: SetRow[] }) {
  const router = useRouter();
  const d = activity.data;
  const [title, setTitle] = useState(activity.title);
  const [notes, setNotes] = useState(activity.notes);
  const [when, setWhen] = useState(toLocal(activity.performed_at));
  const [meal, setMeal] = useState({ meal: String(d.meal ?? "lunch"), kcal: String(d.kcal ?? ""), protein_g: String(d.protein_g ?? ""), carbs_g: String(d.carbs_g ?? ""), fat_g: String(d.fat_g ?? ""), fibre_g: String(d.fibre_g ?? "") });
  const [run, setRun] = useState({ distance_km: String(d.distance_km ?? ""), time: d.duration_s ? duration(Number(d.duration_s)) : "", route_note: String(d.route_note ?? "") });
  const [act, setAct] = useState({ minutes: String(d.minutes ?? ""), intensity: String(d.intensity ?? "moderate") });
  const [swim, setSwim] = useState({ pool_length_m: String(d.pool_length_m ?? "25"), lengths: String(d.lengths ?? ""), time: d.duration_s ? duration(Number(d.duration_s)) : "" });
  const [sets, setSets] = useState(initialSets.map((s) => ({ ...s, reps: String(s.reps), weight: String(s.weight_kg) })));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const groups = [...new Set(sets.map((s) => s.exercise_id))];

  return (
    <form
      className="space-y-4 px-4 pb-8"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const r = await updateActivity(activity.id, {
            title,
            notes,
            performed_at: new Date(when).toISOString(),
            meal: activity.type === "meal" ? { meal: meal.meal, kcal: Number(meal.kcal), protein_g: Number(meal.protein_g), carbs_g: Number(meal.carbs_g), fat_g: Number(meal.fat_g), fibre_g: Number(meal.fibre_g) || 0 } : undefined,
            run: activity.type === "run" ? { distance_km: Number(run.distance_km.replace(",", ".")), duration_s: parseDuration(run.time) || 0, route_note: run.route_note } : undefined,
            swim: activity.type === "swim" ? { pool_length_m: Number(swim.pool_length_m), lengths: Number(swim.lengths), duration_s: parseDuration(swim.time) || 0 } : undefined,
            activity: activity.type === "activity" ? { minutes: Number(act.minutes) || 0, intensity: act.intensity } : undefined,
            sets: activity.type === "workout" ? sets.map((s) => ({ exercise_id: s.exercise_id, reps: Number(s.reps) || 0, weight_kg: Number(s.weight.replace(",", ".")) || 0, feel: s.feel })) : undefined,
          });
          if ("error" in r) return setError(r.error);
          router.push(`/activity/${activity.id}`);
        });
      }}
    >
      <div className="card space-y-3 p-4">
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
        <textarea className="field min-h-16" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" />
        <label className="block text-[12px] text-mute">
          Date and time
          <input type="datetime-local" className="field mt-1" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
      </div>

      {activity.type === "meal" && (
        <div className="card space-y-3 p-4">
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-raised p-1">
            {SLOTS.map((s) => (
              <button key={s} type="button" onClick={() => setMeal({ ...meal, meal: s })} className={`h-9 rounded-md text-[12px] font-semibold capitalize ${meal.meal === s ? "bg-meal text-bg" : "text-mute"}`}>{s}</button>
            ))}
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {(["kcal", "protein_g", "carbs_g", "fat_g", "fibre_g"] as const).map((k) => (
              <label key={k} className="text-[11px] text-mute">
                {{ kcal: "kcal", protein_g: "Protein g", carbs_g: "Carbs g", fat_g: "Fat g", fibre_g: "Fibre g" }[k]}
                <input className="field tabular mt-1 px-2 text-center" inputMode="numeric" value={meal[k]} onChange={(e) => setMeal({ ...meal, [k]: e.target.value })} />
              </label>
            ))}
          </div>
        </div>
      )}

      {activity.type === "run" && (
        <div className="card grid grid-cols-2 gap-2 p-4">
          <label className="text-[12px] text-mute">Distance km<input className="field tabular mt-1" inputMode="decimal" value={run.distance_km} onChange={(e) => setRun({ ...run, distance_km: e.target.value })} /></label>
          <label className="text-[12px] text-mute">Time (h:mm:ss)<input className="field tabular mt-1" value={run.time} onChange={(e) => setRun({ ...run, time: e.target.value })} /></label>
          <label className="col-span-2 text-[12px] text-mute">Route<input className="field mt-1" value={run.route_note} onChange={(e) => setRun({ ...run, route_note: e.target.value })} /></label>
        </div>
      )}

      {activity.type === "swim" && (
        <div className="card grid grid-cols-3 gap-2 p-4">
          <label className="text-[12px] text-mute">Pool m<input className="field tabular mt-1" inputMode="numeric" value={swim.pool_length_m} onChange={(e) => setSwim({ ...swim, pool_length_m: e.target.value })} /></label>
          <label className="text-[12px] text-mute">Lengths<input className="field tabular mt-1" inputMode="numeric" value={swim.lengths} onChange={(e) => setSwim({ ...swim, lengths: e.target.value })} /></label>
          <label className="text-[12px] text-mute">Time<input className="field tabular mt-1" value={swim.time} onChange={(e) => setSwim({ ...swim, time: e.target.value })} /></label>
        </div>
      )}

      {activity.type === "activity" && (
        <div className="card grid grid-cols-2 gap-3 p-4">
          <label className="text-[12px] text-mute">Minutes<input className="field tabular mt-1" inputMode="numeric" value={act.minutes} onChange={(e) => setAct({ ...act, minutes: e.target.value })} /></label>
          <label className="text-[12px] text-mute">
            Effort
            <select className="field mt-1" value={act.intensity} onChange={(e) => setAct({ ...act, intensity: e.target.value })}>
              <option value="light">Light</option>
              <option value="moderate">Moderate</option>
              <option value="heavy">Heavy</option>
            </select>
          </label>
        </div>
      )}
      {activity.type === "workout" &&
        groups.map((exId) => {
          const rows = sets.map((s, i) => ({ s, i })).filter((x) => x.s.exercise_id === exId);
          const first = rows[0]!.s;
          return (
            <section key={exId} className="card p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold">{first.name}</h3>
                <select
                  className="rounded-md border border-line bg-raised px-2 py-1 text-[12px]"
                  value={first.feel ?? ""}
                  onChange={(e) => setSets((xs) => xs.map((x) => (x.exercise_id === exId ? { ...x, feel: e.target.value || null } : x)))}
                >
                  <option value="">Felt…</option>
                  <option value="easy">Easy</option>
                  <option value="doable">Doable</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              {rows.map(({ s, i }, n) => (
                <div key={i} className="mt-2 grid grid-cols-[40px_1fr_1fr_28px] items-center gap-2">
                  <span className="text-[12px] text-mute">Set {n + 1}</span>
                  <input className="field tabular px-2 py-2" inputMode="decimal" value={s.weight} aria-label="Weight kg" onChange={(e) => setSets((xs) => xs.map((x, j) => (j === i ? { ...x, weight: e.target.value } : x)))} />
                  <input className="field tabular px-2 py-2" inputMode="numeric" value={s.reps} aria-label="Reps" onChange={(e) => setSets((xs) => xs.map((x, j) => (j === i ? { ...x, reps: e.target.value } : x)))} />
                  <button type="button" aria-label="Remove set" onClick={() => setSets((xs) => xs.filter((_, j) => j !== i))} className="text-mute"><X size={16} /></button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setSets((xs) => { const last = rows[rows.length - 1]!.i; const copy = [...xs]; copy.splice(last + 1, 0, { ...xs[last]! }); return copy; })}
                className="mt-2 flex items-center gap-1 text-[12px] font-semibold text-mute"
              >
                <Plus size={14} /> Add set
              </button>
            </section>
          );
        })}

      {error && <p className="rounded-lg bg-danger/15 px-4 py-3 text-[14px] text-danger">{error}</p>}
      <button className="btn btn-primary w-full" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
    </form>
  );
}
