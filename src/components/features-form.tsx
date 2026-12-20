"use client";
import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { saveOptions, setFeature, setWarningOff } from "@/app/actions/planner";
import { FEATURES, WARNING_KINDS } from "@/lib/features";

function Switch({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-accent" : "border border-line bg-raised"}`}>
      <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

export function FeaturesForm({ features, warningsOff }: { features: Record<string, boolean>; warningsOff: string[] }) {
  const [f, setF] = useState(features);
  const [off, setOff] = useState(warningsOff);
  const [, start] = useTransition();
  return (
    <div className="card divide-y divide-line">
      {FEATURES.map((x) => (
        <div key={x.key} className="p-4">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <div className="text-[15px] font-semibold">{x.label}</div>
              <div className="text-[12px] text-mute">{x.hint}</div>
            </div>
            <Switch on={!!f[x.key]} onClick={() => { const v = !f[x.key]; setF({ ...f, [x.key]: v }); start(() => setFeature(x.key, v).then(() => undefined)); }} />
          </div>
          {x.key === "warnings" && f.warnings && (
            <div className="mt-3 space-y-2 pl-1">
              {WARNING_KINDS.map((w) => {
                const on = !off.includes(w.key);
                return (
                  <div key={w.key} className="flex items-center justify-between gap-3 text-[13px]">
                    <span>{w.label}</span>
                    <Switch on={on} onClick={() => { setOff(on ? [...off, w.key] : off.filter((k) => k !== w.key)); start(() => setWarningOff(w.key, on)); }} />
                  </div>
                );
              })}
              <p className="text-[11px] text-mute">Macros: weekly average more than 15% off a target (1.5× the usual 10%). Load: hard training on readiness under 70. Sleep: under 6h30 last night or under 7h on average.</p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function ListEditor({ title, items, onChange }: { title: string; items: string[]; onChange: (x: string[]) => void }) {
  const [add, setAdd] = useState("");
  return (
    <div>
      <div className="mb-1.5 text-[13px] font-semibold">{title}</div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((x) => (
          <span key={x} className="chip min-h-8 px-2.5 text-[12px]">
            {x}
            <button aria-label={`Remove ${x}`} onClick={() => onChange(items.filter((y) => y !== x))}><X size={13} /></button>
          </span>
        ))}
      </div>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (add.trim() && !items.includes(add.trim())) onChange([...items, add.trim()]); setAdd(""); }}>
        <input className="field py-2 text-[14px]" value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Add one" />
        <button className="chip">Add</button>
      </form>
    </div>
  );
}

export function OptionsForm({ inputs, outputs }: { inputs: string[]; outputs: string[] }) {
  const [i, setI] = useState(inputs);
  const [o, setO] = useState(outputs);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="card space-y-4 p-4">
      <ListEditor title="Things you did (inputs)" items={i} onChange={(x) => { setI(x); setMsg(null); }} />
      <ListEditor title="How you felt (outputs)" items={o} onChange={(x) => { setO(x); setMsg(null); }} />
      <div className="flex items-center gap-3">
        <button className="btn btn-primary min-h-11 flex-1" disabled={pending} onClick={() => start(async () => { const r = await saveOptions(i, o); setMsg("error" in r ? r.error ?? null : "Saved"); })}>{pending ? "Saving…" : "Save check-in options"}</button>
        {msg && <span className="text-[13px] text-mute">{msg}</span>}
      </div>
    </div>
  );
}
