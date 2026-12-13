"use client";
import { useTransition } from "react";
import { setMuscleGroup } from "@/app/actions/plan";
import { MUSCLE_GROUPS } from "@/lib/muscles";

export function MuscleSelect({ id, value }: { id: string; value: string }) {
  const [pending, start] = useTransition();
  return (
    <label className="card flex items-center justify-between gap-3 p-4 text-[14px]">
      <span className="text-mute">Muscle group</span>
      <select
        className="rounded-lg border border-line bg-raised px-3 py-2 text-ink"
        defaultValue={value}
        disabled={pending}
        onChange={(e) => start(() => setMuscleGroup(id, e.target.value))}
      >
        {MUSCLE_GROUPS.map((g) => <option key={g}>{g}</option>)}
      </select>
    </label>
  );
}
