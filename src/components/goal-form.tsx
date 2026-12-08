"use client";
import { useState, useTransition } from "react";
import { Flag } from "lucide-react";
import { setExerciseGoal } from "@/app/actions/plan";

export function GoalForm({ id, weight, reps, note }: { id: string; weight: number | null; reps: number | null; note: string }) {
  const [w, setW] = useState(weight == null ? "" : String(weight));
  const [r, setR] = useState(reps == null ? "" : String(reps));
  const [n, setN] = useState(note);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  return (
    <form
      className="card space-y-3 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          await setExerciseGoal(id, { weight_kg: w.trim() ? Number(w.replace(",", ".")) : null, reps: r.trim() ? Number(r) : null, note: n });
          setSaved(true);
        });
      }}
    >
      <h3 className="flex items-center gap-2 text-[13px] font-semibold text-mute"><Flag size={14} /> Goal for this exercise</h3>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[12px] text-mute">Weight (kg)<input className="field mt-1" inputMode="decimal" value={w} onChange={(e) => { setW(e.target.value); setSaved(false); }} placeholder="e.g. 60" /></label>
        <label className="text-[12px] text-mute">Reps<input className="field mt-1" inputMode="numeric" value={r} onChange={(e) => { setR(e.target.value); setSaved(false); }} placeholder="e.g. 8" /></label>
      </div>
      <input className="field" value={n} onChange={(e) => { setN(e.target.value); setSaved(false); }} placeholder="Note (optional), e.g. by summer" />
      <button className="btn btn-ghost w-full" disabled={pending}>{saved ? "Saved" : "Save goal"}</button>
    </form>
  );
}
