"use client";
import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { saveHydration } from "@/app/actions/day";

export function HydrationForm({ goal, glasses }: { goal: number; glasses: number[] }) {
  const [g, setG] = useState(String(goal / 1000));
  const [sizes, setSizes] = useState(glasses);
  const [add, setAdd] = useState("");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="card space-y-3 p-4">
      <label className="block text-[12px] text-mute">
        Daily water goal (litres)
        <input className="field tabular mt-1" inputMode="decimal" value={g} onChange={(e) => setG(e.target.value)} />
      </label>
      <div>
        <div className="mb-1 text-[12px] text-mute">Glass sizes (up to 4)</div>
        <div className="flex flex-wrap gap-2">
          {sizes.map((s) => (
            <span key={s} className="chip chip-on">
              {s} ml
              <button aria-label={`Remove ${s} ml`} onClick={() => setSizes(sizes.filter((x) => x !== s))}><X size={14} /></button>
            </span>
          ))}
          {sizes.length < 4 && (
            <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); const n = Math.round(Number(add)); if (n > 0 && n <= 2000 && !sizes.includes(n)) setSizes([...sizes, n].sort((a, b) => a - b)); setAdd(""); }}>
              <input className="field w-24 px-2 py-1.5 text-[14px]" inputMode="numeric" placeholder="ml" value={add} onChange={(e) => setAdd(e.target.value)} />
              <button className="chip">Add</button>
            </form>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary min-h-11 flex-1" disabled={pending} onClick={() => start(async () => { const r = await saveHydration(Number(g.replace(",", ".")) * 1000, sizes); setMsg("error" in r ? r.error! : "Saved"); })}>
          {pending ? "Saving…" : "Save water settings"}
        </button>
        {msg && <span className="text-[13px] text-mute">{msg}</span>}
      </div>
    </div>
  );
}
