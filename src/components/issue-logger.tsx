"use client";
import { useState, useTransition } from "react";
import { HeartCrack } from "lucide-react";
import { setIssues } from "@/app/actions/day";
import { ISSUES_LIST } from "@/lib/issues";

export function IssueLogger({ day, today, issues, note, paused }: { day: string; today: string; issues: string[]; note: string | null; paused: boolean }) {
  const [open, setOpen] = useState(issues.length > 0 || paused);
  const [d, setD] = useState(day);
  const [sel, setSel] = useState(issues);
  const [text, setText] = useState(note ?? "");
  const [pause, setPause] = useState(paused);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="card flex w-full items-center gap-3 p-4 text-left active:scale-[0.99]">
        <HeartCrack size={18} className="text-danger" />
        <span className="flex-1 text-[15px] font-semibold">Feeling unwell or jet-lagged?</span>
        <span className="text-[13px] text-mute">Log it</span>
      </button>
    );

  return (
    <section className="card space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-[15px] font-bold whitespace-nowrap"><HeartCrack size={16} className="text-danger" /> Feeling</h2>
        <input type="date" max={today} value={d} onChange={(e) => { setD(e.target.value); setMsg(null); }} className="field px-2 py-1.5 text-[14px]" style={{ width: 168 }} />
      </div>
      <div className="flex flex-wrap gap-2">
        {ISSUES_LIST.map((i) => {
          const on = sel.includes(i.key);
          return (
            <button key={i.key} onClick={() => setSel(on ? sel.filter((x) => x !== i.key) : [...sel, i.key])} className={`chip ${on ? "chip-on" : ""}`}>
              {i.emoji} {i.label}
            </button>
          );
        })}
      </div>
      <input className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="Note (optional), e.g. migraine from 2pm" />
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block text-[15px] font-semibold">Pause scores for this day</span>
          <span className="block text-[12px] text-mute">The day won&apos;t count in your scores or history.</span>
        </span>
        <button type="button" role="switch" aria-checked={pause} onClick={() => setPause(!pause)} className={`relative h-7 w-12 shrink-0 rounded-full transition ${pause ? "bg-accent" : "bg-raised border border-line"}`}>
          <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${pause ? "left-[22px]" : "left-0.5"}`} />
        </button>
      </label>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary min-h-11 flex-1" disabled={pending} onClick={() => start(async () => { const r = await setIssues(d, sel, text, pause); setMsg("error" in r ? r.error! : "Saved"); })}>
          {pending ? "Saving…" : "Save"}
        </button>
        {msg && <span className="text-[13px] text-mute">{msg}</span>}
      </div>
    </section>
  );
}
