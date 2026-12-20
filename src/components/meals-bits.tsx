"use client";
import { useState, useTransition } from "react";
import { Check, ChevronDown, Plus, RefreshCw, Shuffle, Sparkles, Trash2, X } from "lucide-react";
import { addDatedPlan } from "@/app/actions/week";
import { acceptAll, acceptSuggestion, addShoppingItem, dismissSuggestion, removeShoppingItem, saveMealRules, saveStaples, suggestMeals, swapSuggestion, tickItem } from "@/app/actions/meals";
import { MACRO_KEYS, PLAN_SLOTS, PRESET_KINDS, RULE_MODES, SLOT_NAME, type MacroSet, type PlanSlot, type PresetKind, type Rules } from "@/lib/meals-core";

const KIND_TAG: Record<string, string> = { saved: "Saved", new: "New idea", out: "Eating out", travel: "Travel", office: "Office" };
const MACRO_LABEL: Record<string, string> = { kcal: "kcal", protein_g: "Protein", carbs_g: "Carbs", fat_g: "Fat", fibre_g: "Fibre" };

export type SuggestionView = { day: string; slot: PlanSlot; kind: string; title: string; status: string; ingredients: string[]; note: string | null } & MacroSet;

export function SuggestionCard({ s, weekStart }: { s: SuggestionView; weekStart: string }) {
  const [pending, go] = useTransition();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const accepted = s.status === "accepted";
  return (
    <div className={`rounded-xl border px-3 py-2.5 ${accepted ? "border-meal/40 bg-meal/8" : "border-line bg-card"}`}>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-mute">{SLOT_NAME[s.slot]} · {KIND_TAG[s.kind] ?? s.kind}{accepted ? " · planned" : ""}</div>
          <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-1 text-left text-[15px] font-semibold">
            <span className="truncate">{s.title}</span>
            {(s.ingredients.length > 0 || s.note) && <ChevronDown size={14} className={`shrink-0 text-mute transition ${open ? "rotate-180" : ""}`} />}
          </button>
          <div className="tabular text-[12px] text-mute">{s.kcal} kcal · P {s.protein_g} · C {s.carbs_g} · F {s.fat_g} · Fibre {s.fibre_g}</div>
        </div>
        {!accepted && (
          <>
            <button aria-label="Another option" disabled={pending} onClick={() => go(async () => { const r = await swapSuggestion(s.day, s.slot, weekStart); if ("note" in r && r.note) setErr(r.note); })} className="flex h-9 w-9 items-center justify-center bg-raised text-mute">
              <Shuffle size={15} className={pending ? "animate-pulse" : ""} />
            </button>
            <button aria-label="Dismiss" disabled={pending} onClick={() => go(() => dismissSuggestion(s.day, s.slot))} className="flex h-9 w-9 items-center justify-center bg-raised text-mute"><X size={15} /></button>
            <button aria-label="Plan it" disabled={pending} onClick={() => go(async () => { const r = await acceptSuggestion(s.day, s.slot); if ("error" in r && r.error) setErr(r.error); })} className="flex h-9 w-9 items-center justify-center bg-meal/20 text-meal"><Check size={16} /></button>
          </>
        )}
      </div>
      {open && (
        <div className="mt-2 space-y-1.5 border-t border-line pt-2 text-[13px]">
          {s.note && <p className="text-mute">{s.note}</p>}
          {s.ingredients.length > 0 && <ul className="list-disc pl-5">{s.ingredients.map((i) => <li key={i}>{i}</li>)}</ul>}
        </div>
      )}
      {err && <p className="mt-1 text-[12px] text-danger">{err}</p>}
    </div>
  );
}

export function SuggestActions({ weekStart, hasSuggestions, open }: { weekStart: string; hasSuggestions: boolean; open: number }) {
  const [pending, go] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <button disabled={pending} onClick={() => go(async () => { const r = await suggestMeals(weekStart); setMsg(("note" in r && r.note) || ("error" in r && r.error) || (r && "count" in r && !r.count ? "Nothing to suggest: every meal is planned." : null)); })} className="btn btn-primary min-h-11 flex-1 gap-1.5">
          {hasSuggestions ? <RefreshCw size={15} className={pending ? "animate-spin" : ""} /> : <Sparkles size={15} />} {pending ? "Thinking…" : hasSuggestions ? "Suggest again" : "Suggest meals"}
        </button>
        {open > 0 && (
          <button disabled={pending} onClick={() => go(async () => { await acceptAll(weekStart); setMsg(null); })} className="btn btn-ghost min-h-11 gap-1.5"><Check size={15} /> Plan all {open}</button>
        )}
      </div>
      {msg && <p className="text-[13px] text-mute">{msg}</p>}
    </div>
  );
}

export function MealRulesForm({ rules, presets, meals }: { rules: Rules; presets: Record<PresetKind, MacroSet>; meals: { id: string; name: string }[] }) {
  const [r, setR] = useState<Rules>(rules);
  const [p, setP] = useState<Record<string, Record<string, string>>>(() => Object.fromEntries(PRESET_KINDS.map((k) => [k.key, Object.fromEntries(MACRO_KEYS.map((m) => [m, String(presets[k.key][m])]))])));
  const [pending, go] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const toggleMeal = (slot: PlanSlot, id: string) => {
    const cur = r[slot];
    const has = cur.meals.includes(id);
    const next = cur.mode === "fixed" ? (has ? [] : [id]) : has ? cur.meals.filter((x) => x !== id) : [...cur.meals, id];
    setR({ ...r, [slot]: { ...cur, meals: next } });
  };
  return (
    <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); go(async () => { const res = await saveMealRules(r, p); setMsg("error" in res && res.error ? res.error : "Saved."); }); }}>
      {PLAN_SLOTS.map((slot) => (
        <div key={slot} className="card space-y-2.5 p-4">
          <h3 className="text-[15px] font-bold">{SLOT_NAME[slot]}</h3>
          <select className="field" value={r[slot].mode} onChange={(e) => setR({ ...r, [slot]: { ...r[slot], mode: e.target.value as Rules[PlanSlot]["mode"] } })}>
            {RULE_MODES.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
          <p className="text-[12px] text-mute">{RULE_MODES.find((m) => m.key === r[slot].mode)?.hint}</p>
          {(r[slot].mode === "fixed" || r[slot].mode === "rotate") && (
            meals.length ? (
              <div className="flex flex-wrap gap-1.5">
                {meals.map((m) => (
                  <button type="button" key={m.id} onClick={() => toggleMeal(slot, m.id)} className={`chip min-h-8 px-3 text-[12px] ${r[slot].meals.includes(m.id) ? "chip-on" : ""}`}>{m.name}</button>
                ))}
              </div>
            ) : <p className="text-[12px] text-mute">Save some meals first, then pick them here.</p>
          )}
        </div>
      ))}
      <div className="space-y-2.5">
        <h3 className="font-display text-[16px] font-bold">Preset values</h3>
        <p className="text-[12px] text-mute">Used when your calendar says you&apos;re out, travelling, or in a Staffed week.</p>
        {PRESET_KINDS.map((k) => (
          <div key={k.key} className="card space-y-2 p-4">
            <div className="text-[14px] font-semibold">{k.label} <span className="text-[12px] font-normal text-mute">· {k.hint}</span></div>
            <div className="grid grid-cols-5 gap-1.5">
              {MACRO_KEYS.map((m) => (
                <label key={m} className="text-[11px] text-mute">
                  {MACRO_LABEL[m]}
                  <input className="field tabular mt-1 px-2 text-center" inputMode="numeric" value={p[k.key]?.[m] ?? ""} onChange={(e) => setP({ ...p, [k.key]: { ...p[k.key], [m]: e.target.value } })} />
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      {msg && <p className="text-[13px] text-accent">{msg}</p>}
      <button className="btn btn-primary min-h-11 w-full" disabled={pending}>{pending ? "Saving…" : "Save meal settings"}</button>
    </form>
  );
}

export function StaplesForm({ staples }: { staples: string[] }) {
  const [list, setList] = useState(staples);
  const [add, setAdd] = useState("");
  const [pending, go] = useTransition();
  const save = (next: string[]) => { setList(next); go(() => saveStaples(next).then(() => undefined)); };
  return (
    <div className="card overflow-hidden">
      <ul className="divide-y divide-line">
        {list.map((s) => (
          <li key={s} className="flex items-center gap-2 px-4 py-2.5 text-[14px]">
            <span className="flex-1">{s}</span>
            <button aria-label={`Remove ${s}`} disabled={pending} className="p-1 text-mute" onClick={() => save(list.filter((x) => x !== s))}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
      <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); if (add.trim()) { save([...list, add.trim()]); setAdd(""); } }}>
        <input className="field flex-1" value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Add, e.g. Coffee" />
        <button className="btn btn-primary min-h-11 px-4" disabled={pending}><Plus size={16} /></button>
      </form>
    </div>
  );
}

type Item = { name: string; checked: boolean; id?: string; count?: number; meals?: string[] };

function Row({ item, onTick, onRemove }: { item: Item; onTick: (v: boolean) => void; onRemove?: () => void }) {
  const [checked, setChecked] = useState(item.checked);
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <button aria-label={checked ? "Untick" : "Tick"} onClick={() => { setChecked(!checked); onTick(!checked); }} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${checked ? "border-meal bg-meal text-bg" : "border-line"}`}>
        {checked && <Check size={14} strokeWidth={3} />}
      </button>
      <div className={`min-w-0 flex-1 ${checked ? "text-mute line-through" : ""}`}>
        <div className="text-[14px]">{item.name}{item.count && item.count > 1 ? <span className="text-mute"> ×{item.count}</span> : null}</div>
        {item.meals && item.meals.length > 0 && <div className="truncate text-[11px] text-mute no-underline">{item.meals.join(", ")}</div>}
      </div>
      {onRemove && <button aria-label="Remove" className="p-1 text-mute" onClick={onRemove}><X size={15} /></button>}
    </li>
  );
}

export function ShoppingList({ weekStart, fromMeals, manual, staples }: { weekStart: string; fromMeals: Item[]; manual: Item[]; staples: Item[] }) {
  const [, go] = useTransition();
  const [add, setAdd] = useState("");
  const tick = (source: "meal" | "staple" | "manual", name: string) => (v: boolean) => go(() => tickItem(weekStart, source, name, v));
  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h2 className="text-[15px] font-bold">From your meals</h2>
        {fromMeals.length ? (
          <ul className="card divide-y divide-line">{fromMeals.map((i) => <Row key={`${weekStart}m${i.name}`} item={i} onTick={tick("meal", i.name)} />)}</ul>
        ) : <p className="text-[13px] text-mute">Plan meals that have ingredients and they&apos;ll show here.</p>}
      </section>
      <section className="space-y-2">
        <h2 className="text-[15px] font-bold">Added</h2>
        <div className="card overflow-hidden">
          {manual.length > 0 && <ul className="divide-y divide-line">{manual.map((i) => <Row key={i.id} item={i} onTick={tick("manual", i.name)} onRemove={() => go(() => removeShoppingItem(i.id!))} />)}</ul>}
          <form className={`flex gap-2 p-3 ${manual.length ? "border-t border-line" : ""}`} onSubmit={(e) => { e.preventDefault(); const n = add; setAdd(""); go(() => addShoppingItem(weekStart, n).then(() => undefined)); }}>
            <input className="field flex-1" value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Add something" />
            <button className="btn btn-primary min-h-11 px-4"><Plus size={16} /></button>
          </form>
        </div>
      </section>
      <section className="space-y-2">
        <h2 className="text-[15px] font-bold">Check we have</h2>
        <ul className="card divide-y divide-line">{staples.map((i) => <Row key={`${weekStart}s${i.name}`} item={i} onTick={tick("staple", i.name)} />)}</ul>
      </section>
    </div>
  );
}

export function AddWorkoutButton({ day, templateId, name }: { day: string; templateId: string; name: string }) {
  const [pending, go] = useTransition();
  const [added, setAdded] = useState(false);
  if (added) return <span className="text-[12px] font-semibold text-accent">Added</span>;
  return (
    <button disabled={pending} onClick={() => go(async () => { const r = await addDatedPlan(day, "workout", templateId, name); if (!("error" in r)) setAdded(true); })} className="chip min-h-8 gap-1 px-2.5 text-[12px]">
      <Plus size={13} /> Add
    </button>
  );
}
