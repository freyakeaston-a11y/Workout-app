"use client";
import { useState, useTransition } from "react";
import { setWeekMode } from "@/app/actions/planner";
import { WEEK_MODES } from "@/lib/features";
import { ISSUES_LIST } from "@/lib/issues";

type Mode = { mode: string; reasons: string[]; pause_tracking: boolean; cycle_day: number | null } | null;

export function WeekModePicker({ weekStart, current, label = "This week" }: { weekStart: string; current: Mode; label?: string }) {
  const [mode, setMode] = useState(current?.mode ?? null);
  const [reasons, setReasons] = useState(current?.reasons ?? []);
  const [pause, setPause] = useState(current?.pause_tracking ?? false);
  const [cycle, setCycle] = useState(current?.cycle_day ? String(current.cycle_day) : "");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const save = (m: string | null, extra?: Parameters<typeof setWeekMode>[2]) => start(async () => { const r = await setWeekMode(weekStart, m, extra); setMsg("error" in r ? r.error ?? null : m === "under" ? "Saved" : null); });

  return (
    <div className="space-y-2.5">
      <div className="text-[12px] text-mute">{label}</div>
      <div className="grid grid-cols-3 gap-1.5">
        {WEEK_MODES.map((m) => {
          const on = mode === m.key;
          return (
            <button
              key={m.key}
              disabled={pending}
              onClick={() => { const next = on ? null : m.key; setMode(next); setMsg(null); if (next !== "under") save(next); }}
              className={`chip min-h-9 justify-center px-2 text-[13px] whitespace-nowrap ${on ? "chip-on" : ""}`}
              title={m.hint}
            >
              {m.emoji} {m.label}
            </button>
          );
        })}
      </div>
      {mode === "under" && (
        <div className="space-y-2.5 rounded-lg border border-line bg-raised/50 p-3">
          <div className="text-[13px] font-semibold">What&apos;s going on?</div>
          <div className="flex flex-wrap gap-1.5">
            {ISSUES_LIST.map((i) => (
              <button key={i.key} onClick={() => setReasons(reasons.includes(i.key) ? reasons.filter((x) => x !== i.key) : [...reasons, i.key])} className={`chip min-h-8 px-2.5 text-[12px] ${reasons.includes(i.key) ? "chip-on" : ""}`}>
                {i.emoji} {i.label}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between gap-3 text-[14px]">
            <span>
              <span className="block font-semibold">Turn off tracking this week</span>
              <span className="block text-[12px] text-mute">Scores pause and missing days don&apos;t count.</span>
            </span>
            <button type="button" role="switch" aria-checked={pause} onClick={() => setPause(!pause)} className={`relative h-7 w-12 shrink-0 rounded-full transition ${pause ? "bg-accent" : "border border-line bg-raised"}`}>
              <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${pause ? "left-[22px]" : "left-0.5"}`} />
            </button>
          </label>
          <label className="flex items-center justify-between gap-3 text-[14px]">
            <span className="font-semibold">Cycle day <span className="font-normal text-mute">(optional)</span></span>
            <input className="field px-2 py-1.5 text-center" style={{ width: 80 }} inputMode="numeric" value={cycle} onChange={(e) => setCycle(e.target.value)} placeholder="–" />
          </label>
          <div className="flex items-center gap-3">
            <button className="btn btn-primary min-h-10 flex-1" disabled={pending} onClick={() => save("under", { reasons, pause, cycle_day: Number(cycle) || null })}>{pending ? "Saving…" : "Save"}</button>
            {msg && <span className="text-[12px] text-mute">{msg}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
