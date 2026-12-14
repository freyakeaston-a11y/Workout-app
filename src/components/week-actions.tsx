"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Plus, X } from "lucide-react";
import { addDatedPlan, copyWeek } from "@/app/actions/week";
import { removeScheduleItem } from "@/app/actions/plan";
import { ACTIVITY_KINDS } from "@/lib/activities";

export function AddPlan({ day, templates }: { day: string; templates: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const add = (kind: string, templateId: string | null, label = "") => start(async () => { await addDatedPlan(day, kind, templateId, label); setOpen(false); });
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="flex items-center gap-1 text-[12px] font-semibold text-mute">
        <Plus size={13} /> Workout
      </button>
    );
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {templates.map((t) => (
        <button key={t.id} disabled={pending} onClick={() => add("workout", t.id)} className="chip min-h-8 px-2.5 text-[12px]">{t.name}</button>
      ))}
      <button disabled={pending} onClick={() => add("run", null, "Run")} className="chip min-h-8 px-2.5 text-[12px]">🏃 Run</button>
      <button disabled={pending} onClick={() => add("swim", null, "Swim")} className="chip min-h-8 px-2.5 text-[12px]">🏊 Swim</button>
      {ACTIVITY_KINDS.slice(0, 8).map((k) => (
        <button key={k.key} disabled={pending} onClick={() => add("activity", null, k.label)} className="chip min-h-8 px-2.5 text-[12px]">{k.emoji} {k.label}</button>
      ))}
      <button disabled={pending} onClick={() => add("rest", null, "Rest")} className="chip min-h-8 px-2.5 text-[12px]">Rest</button>
      <button onClick={() => setOpen(false)} aria-label="Close" className="chip min-h-8 px-2"><X size={13} /></button>
    </div>
  );
}

export function RemovePlan({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button aria-label="Remove plan" disabled={pending} onClick={() => start(() => removeScheduleItem(id))} className="text-mute">
      <X size={13} />
    </button>
  );
}

export function CopyWeek({ from, thisWeek, nextWeek }: { from: string; thisWeek: string; nextWeek: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const go = (to: string, label: string) =>
    start(async () => {
      const r = await copyWeek(from, to);
      if ("error" in r) return setMsg(r.error ?? "Couldn't copy");
      setMsg(`Copied ${r.plans} workout${r.plans === 1 ? "" : "s"} and ${r.meals} meal${r.meals === 1 ? "" : "s"} into ${label}.`);
      router.push(`/schedule?w=${to}`);
    });
  return (
    <div className="card p-3.5">
      <div className="flex items-center gap-2 text-[14px] font-semibold"><Copy size={15} className="text-accent" /> Repeat this week</div>
      <p className="mt-0.5 text-[12px] text-mute">Copies its workouts and meals as plans. Days already past are skipped.</p>
      <div className="mt-2.5 flex gap-2">
        {from !== thisWeek && <button disabled={pending} onClick={() => go(thisWeek, "this week")} className="chip flex-1 justify-center">Into this week</button>}
        {from !== nextWeek && <button disabled={pending} onClick={() => go(nextWeek, "next week")} className="chip flex-1 justify-center">Into next week</button>}
      </div>
      {msg && <p className="mt-2 text-[12px] text-mute">{msg}</p>}
    </div>
  );
}
