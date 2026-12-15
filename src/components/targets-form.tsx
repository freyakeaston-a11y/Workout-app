"use client";
import { useState, useTransition } from "react";
import { saveTargets } from "@/app/actions/food";
import type { Targets } from "@/lib/types";

const FIELDS = [
  ["kcal", "Calories"],
  ["protein_g", "Protein g"],
  ["carbs_g", "Carbs g"],
  ["fat_g", "Fat g"],
  ["fibre_g", "Fibre g"],
] as const;

export function TargetsForm({ targets }: { targets: Targets }) {
  const [f, setF] = useState<Record<string, string>>(Object.fromEntries(FIELDS.map(([k]) => [k, targets[k] == null ? "" : String(targets[k])])));
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form
      className="card space-y-3 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveTargets({ kcal: f.kcal, protein_g: f.protein_g, carbs_g: f.carbs_g, fat_g: f.fat_g, fibre_g: f.fibre_g });
          setMsg("error" in r ? r.error ?? null : "note" in r && r.note ? r.note : "Saved.");
        });
      }}
    >
      <div className="grid grid-cols-5 gap-1.5">
        {FIELDS.map(([k, label]) => (
          <label key={k} className="text-[11px] text-mute">
            {label}
            <input className="field tabular mt-1 px-2 text-center" inputMode="numeric" placeholder="–" value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setMsg(null); }} />
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary flex-1" disabled={pending}>{pending ? "Saving…" : "Save targets"}</button>
        {msg && <span className="text-[13px] text-mute">{msg}</span>}
      </div>
      <p className="text-[12px] text-mute">A day counts as on target when every number you set is within 10% (fibre: at least 90% of it, more is fine). Leave one blank to not track it.</p>
    </form>
  );
}
