"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Dumbbell, Loader2, Sparkles, Target, Utensils } from "lucide-react";
import { ACTIVITY_LEVELS, AIMS, type HealthGoal } from "@/lib/health-goal";
import { MUSCLE_GROUPS } from "@/lib/muscles";
import { addGoalMeal, addGoalWorkout, applyGoalTargets, makeGoalPlan, reviewGoal, saveHealthGoal } from "@/app/actions/goal";

const MUSCLES = MUSCLE_GROUPS.filter((m) => m !== "Other");

export function GoalForm({ goal, hasPlan }: { goal: HealthGoal; hasPlan: boolean }) {
  const [g, setG] = useState<HealthGoal>(goal);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, startSave] = useTransition();
  const [planning, startPlan] = useTransition();
  const router = useRouter();
  const set = <K extends keyof HealthGoal>(k: K, v: HealthGoal[K]) => setG((x) => ({ ...x, [k]: v }));
  const toggle = (k: "aims" | "muscles", v: string) => set(k, (g[k] ?? []).includes(v) ? (g[k] ?? []).filter((x) => x !== v) : [...(g[k] ?? []), v]);
  const numField = (k: "age" | "height_cm" | "weight_kg" | "target_weight_kg" | "body_fat_pct" | "sessions_per_week", label: string, unit?: string) => (
    <label className="block text-[12px] text-mute">
      {label}
      <div className="relative mt-1">
        <input inputMode="decimal" className="field pr-9" value={g[k] ?? ""} onChange={(e) => set(k, e.target.value === "" ? null : (e.target.value.replace(/[^\d.]/g, "") as unknown as number))} />
        {unit && <span className="absolute top-1/2 right-3 -translate-y-1/2 text-[12px] text-mute">{unit}</span>}
      </div>
    </label>
  );
  const save = (thenPlan: boolean) => {
    const run = async () => {
      setMsg(null);
      const r = await saveHealthGoal(g);
      if ("error" in r && r.error) return setMsg(r.error);
      if (!thenPlan) return setMsg("Saved.");
      setMsg("Working out your plan. This takes about a minute…");
      const p = await makeGoalPlan();
      if ("error" in p && p.error) return setMsg(p.error);
      setMsg(null);
      router.refresh();
    };
    // A failed or timed-out request shows a message here instead of crashing the page.
    const safe = async () => {
      try {
        await run();
      } catch {
        setMsg(thenPlan ? "The plan took too long or the connection dropped. Try again: it usually works second time." : "Couldn't save. Check your connection and try again.");
      }
    };
    if (thenPlan) startPlan(safe);
    else startSave(safe);
  };
  const muscleAim = (g.aims ?? []).some((a) => a === "build_muscle" || a === "strength");
  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 text-[13px] font-semibold">What are you working towards?</div>
        <div className="flex flex-wrap gap-2">
          {AIMS.map((a) => {
            const on = (g.aims ?? []).includes(a.key);
            return <button key={a.key} type="button" aria-pressed={on} onClick={() => toggle("aims", a.key)} className={`chip ${on ? "chip-on" : ""}`}>{on && <Check size={13} />} {a.label}</button>;
          })}
        </div>
      </div>
      {muscleAim && (
        <div>
          <div className="mb-2 text-[13px] font-semibold">Which muscles?</div>
          <div className="flex flex-wrap gap-2">
            {MUSCLES.map((m) => {
              const on = (g.muscles ?? []).includes(m);
              return <button key={m} type="button" aria-pressed={on} onClick={() => toggle("muscles", m)} className={`chip ${on ? "chip-on" : ""}`}>{m}</button>;
            })}
          </div>
        </div>
      )}
      <label className="block text-[13px] font-semibold">
        In your own words
        <textarea rows={4} className="field mt-1.5 font-normal" placeholder="e.g. My LDL came back high, I want to bring it down by summer without losing the muscle I've built. I'd also like rounder glutes and to run 10k." value={g.details ?? ""} onChange={(e) => set("details", e.target.value)} />
      </label>
      <div>
        <div className="mb-2 text-[13px] font-semibold">About you <span className="font-normal text-mute">(optional, makes the numbers better)</span></div>
        <div className="grid grid-cols-2 gap-3">
          {numField("age", "Age")}
          <label className="block text-[12px] text-mute">Sex
            <select className="field mt-1" value={g.sex ?? ""} onChange={(e) => set("sex", e.target.value || null)}>
              <option value="">–</option><option>Female</option><option>Male</option><option>Other</option>
            </select>
          </label>
          {numField("height_cm", "Height", "cm")}
          {numField("weight_kg", "Weight", "kg")}
          {numField("target_weight_kg", "Goal weight", "kg")}
          {numField("body_fat_pct", "Body fat", "%")}
          <label className="block text-[12px] text-mute">Day to day
            <select className="field mt-1" value={g.activity_level ?? ""} onChange={(e) => set("activity_level", e.target.value || null)}>
              <option value="">–</option>{ACTIVITY_LEVELS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
          {numField("sessions_per_week", "Sessions a week")}
        </div>
      </div>
      <label className="block text-[12px] text-mute">How you eat<input className="field mt-1" placeholder="e.g. vegetarian, high protein, love pasta" value={g.diet ?? ""} onChange={(e) => set("diet", e.target.value)} /></label>
      <label className="block text-[12px] text-mute">Avoid or can&apos;t eat<input className="field mt-1" placeholder="e.g. nuts, shellfish" value={g.avoid ?? ""} onChange={(e) => set("avoid", e.target.value)} /></label>
      <label className="block text-[12px] text-mute">By when<input className="field mt-1" placeholder="e.g. June, or no rush" value={g.by_when ?? ""} onChange={(e) => set("by_when", e.target.value)} /></label>
      {msg && <p className={`text-[13px] ${/fail|first|key|Couldn|Run/.test(msg) ? "text-danger" : "text-mute"}`}>{msg}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => save(false)} disabled={saving || planning} className="btn flex-1 border border-line">{saving ? "Saving…" : "Save"}</button>
        <button type="button" onClick={() => save(true)} disabled={saving || planning} className="btn btn-primary flex-[2]">
          {planning ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />} {hasPlan ? "Save and redo my plan" : "Save and make my plan"}
        </button>
      </div>
    </div>
  );
}

function ActionButton({ label, doneLabel, icon, run }: { label: string; doneLabel: string; icon: React.ReactNode; run: () => Promise<{ error?: string } | { ok: true } | object> }) {
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pending || done}
        onClick={() => start(async () => { setErr(null); try { const r = (await run()) as { error?: string }; if (r?.error) setErr(r.error); else setDone(true); } catch { setErr("Didn't work. Try again."); } })}
        className={`flex h-8 shrink-0 items-center gap-1 px-2.5 text-[12px] font-semibold whitespace-nowrap ${done ? "text-accent" : "border border-line"}`}
      >
        {done ? <Check size={13} /> : pending ? <Loader2 size={13} className="animate-spin" /> : icon} {done ? doneLabel : label}
      </button>
      {err && <span className="text-[10px] text-danger">{err}</span>}
    </span>
  );
}

export function UseTargetsButton() {
  return <ActionButton label="Use as my targets" doneLabel="Targets updated" icon={<Target size={13} />} run={applyGoalTargets} />;
}
export function AddWorkoutButton({ index }: { index: number }) {
  return <ActionButton label="Add to workouts" doneLabel="Added" icon={<Dumbbell size={13} />} run={() => addGoalWorkout(index)} />;
}
export function SaveGoalMealButton({ index }: { index: number }) {
  return <ActionButton label="Save meal" doneLabel="Saved" icon={<Utensils size={13} />} run={() => addGoalMeal(index)} />;
}

export function ReviewButton({ again }: { again: boolean }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  return (
    <div>
      <button type="button" disabled={pending} onClick={() => start(async () => { setErr(null); try { const r = await reviewGoal(); if ("error" in r && r.error) setErr(r.error); else router.refresh(); } catch { setErr("That took too long or the connection dropped. Try again."); } })} className="btn btn-primary w-full">
        {pending && <Loader2 size={17} className="animate-spin" />} {pending ? "Checking your last two weeks…" : again ? "Check again" : "Check my last two weeks"}
      </button>
      {err && <p className="mt-1.5 text-[12px] text-danger">{err}</p>}
    </div>
  );
}
