"use client";
import { useState, useTransition } from "react";
import { Archive, Pencil, Plus } from "lucide-react";
import { archiveSavedMeal, saveSavedMeal } from "@/app/actions/food";
import type { Macros } from "@/lib/types";

type Meal = { id: string; name: string; ingredients?: string[] | null } & Macros;
const EMPTY = { name: "", kcal: "", protein_g: "", carbs_g: "", fat_g: "", fibre_g: "", ingredients: "" };

export function SavedMeals({ meals }: { meals: Meal[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [f, setF] = useState(EMPTY);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const form = (
    <form
      className="space-y-2 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveSavedMeal({ ...f, ingredients: f.ingredients.split("\n"), id: editing === "new" ? undefined : editing ?? undefined });
          if ("error" in r && r.error) return setError(r.error);
          setEditing(null);
          setF(EMPTY);
        });
      }}
    >
      <input className="field" placeholder="e.g. Overnight oats" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
      <div className="grid grid-cols-5 gap-1.5">
        {(["kcal", "protein_g", "carbs_g", "fat_g", "fibre_g"] as const).map((k) => (
          <label key={k} className="text-[11px] text-mute">
            {{ kcal: "kcal", protein_g: "Protein g", carbs_g: "Carbs g", fat_g: "Fat g", fibre_g: "Fibre g" }[k]}
            <input className="field tabular mt-1 px-2 text-center" inputMode="numeric" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder="0" />
          </label>
        ))}
      </div>
      <label className="block text-[11px] text-mute">
        Ingredients for one portion, one per line (for the shopping list)
        <textarea rows={3} className="field mt-1 text-[13px]" value={f.ingredients} onChange={(e) => setF({ ...f, ingredients: e.target.value })} placeholder={"200g chicken breast\n1 sweet potato\nSpinach"} />
      </label>
      {error && <p className="text-[13px] text-danger">{error}</p>}
      <div className="flex gap-2">
        <button className="btn btn-primary flex-1" disabled={pending}>Save meal</button>
        <button type="button" className="btn btn-ghost" onClick={() => { setEditing(null); setF(EMPTY); }}>Cancel</button>
      </div>
    </form>
  );

  return (
    <div className="card overflow-hidden">
      <ul className="divide-y divide-line">
        {meals.map((m) =>
          editing === m.id ? (
            <li key={m.id}>{form}</li>
          ) : (
            <li key={m.id} className="flex items-center gap-2 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px]">{m.name}</div>
                <div className="tabular text-[12px] text-mute">{m.kcal} kcal · P {m.protein_g}g · C {m.carbs_g}g · F {m.fat_g}g · Fibre {m.fibre_g ?? 0}g{(m.ingredients ?? []).length ? ` · ${(m.ingredients ?? []).length} ingredients` : ""}</div>
              </div>
              <button aria-label={`Edit ${m.name}`} className="flex h-9 w-9 items-center justify-center rounded-full text-mute active:bg-raised" onClick={() => { setEditing(m.id); setF({ name: m.name, kcal: String(m.kcal), protein_g: String(m.protein_g), carbs_g: String(m.carbs_g), fat_g: String(m.fat_g), fibre_g: String(m.fibre_g ?? 0), ingredients: (m.ingredients ?? []).join("\n") }); }}>
                <Pencil size={16} />
              </button>
              <button aria-label={`Archive ${m.name}`} disabled={pending} className="flex h-9 w-9 items-center justify-center rounded-full text-mute active:bg-raised" onClick={() => start(() => archiveSavedMeal(m.id, true))}>
                <Archive size={16} />
              </button>
            </li>
          ),
        )}
      </ul>
      {editing === "new" ? (
        <div className={meals.length ? "border-t border-line" : ""}>{form}</div>
      ) : (
        <button className={`flex h-12 w-full items-center justify-center gap-1.5 text-[14px] font-semibold text-mute ${meals.length ? "border-t border-line" : ""}`} onClick={() => { setEditing("new"); setF(EMPTY); }}>
          <Plus size={16} /> Add a meal
        </button>
      )}
    </div>
  );
}
