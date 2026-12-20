"use client";
import { useState, useTransition } from "react";
import { ChevronDown, Footprints } from "lucide-react";
import { setDailyValue, setManualSteps } from "@/app/actions/day";
import { DAILY_INPUTS, FEELINGS } from "@/lib/daily";

const SHOWN = 4;

/** Steps (from Oura, or typed in) and the daily inputs. Tap an answer again to clear it: blank stays blank. */
export function DailyInputs({ day, steps, stepsFrom, values }: { day: string; steps: number | null; stepsFrom: "device" | "manual" | null; values: Record<string, boolean | number> }) {
  const [pending, go] = useTransition();
  const [vals, setVals] = useState(values);
  const [more, setMore] = useState(false);
  const [typed, setTyped] = useState(stepsFrom === "manual" && steps != null ? String(steps) : "");
  const [err, setErr] = useState<string | null>(null);
  const set = (key: string, v: boolean | number | null) => {
    const next = { ...vals };
    if (v == null) delete next[key];
    else next[key] = v;
    setVals(next);
    go(async () => { const r = await setDailyValue(day, "daily_in", key, v); setErr("error" in r && r.error ? r.error : null); });
  };
  const saveSteps = () => go(async () => { const r = await setManualSteps(day, typed.trim() ? Number(typed.replace(/[^\d]/g, "")) : null); setErr("error" in r && r.error ? r.error : null); });
  const list = more ? DAILY_INPUTS : DAILY_INPUTS.slice(0, SHOWN);
  return (
    <section className="card">
      <div className="flex items-center justify-between px-4 pt-3.5 pb-1">
        <h3 className="text-[15px] font-bold">Today&apos;s inputs</h3>
        <span className="text-[11px] text-mute">Tap again to clear</span>
      </div>
      <div className="divide-y divide-line">
        <div className="flex items-center gap-3 px-4 py-3">
          <Footprints size={16} className="shrink-0 text-run" />
          <span className="flex-1 text-[14px] font-semibold">Steps</span>
          {stepsFrom === "device" ? (
            <span className="tabular text-[14px] font-semibold">{steps!.toLocaleString()} <span className="text-[12px] font-normal text-mute">from Oura</span></span>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); saveSteps(); }}>
              <input className="field tabular w-24 px-2 py-1.5 text-center text-[14px]" inputMode="numeric" placeholder="No data" value={typed} onChange={(e) => setTyped(e.target.value)} onBlur={saveSteps} aria-label="Steps" />
            </form>
          )}
        </div>
        {list.map((k) => (
          <div key={k.key} className="px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="flex-1 text-[14px] font-semibold">{k.label}</span>
              {k.type === "yesno" && (
                <div className="flex gap-1.5">
                  {([true, false] as const).map((v) => (
                    <button key={String(v)} disabled={pending} onClick={() => set(k.key, vals[k.key] === v ? null : v)} className={`chip min-h-8 px-3 text-[12px] ${vals[k.key] === v ? "chip-on" : ""}`}>{v ? "Yes" : "No"}</button>
                  ))}
                </div>
              )}
              {k.type !== "yesno" && <span className="tabular text-[12px] text-mute">{vals[k.key] == null ? "Not logged" : k.type === "minutes" ? (vals[k.key] === 0 ? "None" : `${vals[k.key]} min`) : `${vals[k.key]}`}</span>}
            </div>
            {k.type !== "yesno" && (
              <div className="mt-2 grid grid-cols-5 gap-1.5">
                {k.choices!.map((c, i) => (
                  <button key={c} disabled={pending} onClick={() => set(k.key, vals[k.key] === c ? null : c)} className={`chip min-h-8 justify-center px-1 text-[12px] ${vals[k.key] === c ? "chip-on" : ""}`}>
                    {c === 0 ? "None" : i === k.choices!.length - 1 ? `${c}+` : c}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <button onClick={() => setMore(!more)} className="flex w-full items-center justify-center gap-1 border-t border-line py-2.5 text-[13px] font-semibold text-accent">
        {more ? "Fewer" : `${DAILY_INPUTS.length - SHOWN} more`} <ChevronDown size={14} className={more ? "rotate-180" : ""} />
      </button>
      {err && <p className="px-4 pb-3 text-[12px] text-danger">{err}</p>}
    </section>
  );
}

/** How you feel: each 1 to 5. */
export function FeelingsCard({ day, values, title = "How you feel" }: { day: string; values: Record<string, number>; title?: string }) {
  const [, go] = useTransition();
  const [vals, setVals] = useState(values);
  const [err, setErr] = useState<string | null>(null);
  const set = (key: string, v: number | null) => {
    const next = { ...vals };
    if (v == null) delete next[key];
    else next[key] = v;
    setVals(next);
    go(async () => { const r = await setDailyValue(day, "feelings", key, v); setErr("error" in r && r.error ? r.error : null); });
  };
  return (
    <section className="card">
      <div className="flex items-center justify-between px-4 pt-3.5 pb-1">
        <h3 className="text-[15px] font-bold">{title}</h3>
        <span className="text-[11px] text-mute">1 low · 5 high</span>
      </div>
      <ul className="divide-y divide-line">
        {FEELINGS.map((f) => (
          <li key={f.key} className="flex items-center gap-3 px-4 py-2.5">
            <span className="w-5 text-center text-[15px]">{f.emoji}</span>
            <span className="flex-1 text-[14px] font-semibold">{f.label}</span>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  aria-label={`${f.label} ${n} of 5`}
                  onClick={() => set(f.key, vals[f.key] === n ? null : n)}
                  className={`tabular h-8 w-8 border text-[12px] font-semibold ${vals[f.key] != null && n <= vals[f.key]! ? "border-accent bg-accent text-accent-ink" : "border-line bg-card text-mute"}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {err && <p className="px-4 pb-3 text-[12px] text-danger">{err}</p>}
    </section>
  );
}

/**
 * Inputs and How you feel as two small widgets side by side. Tap one to open it in full below; tap again to fold it.
 */
export function InputWidgets({ day, steps, stepsFrom, inputs, feelings }: { day: string; steps: number | null; stepsFrom: "device" | "manual" | null; inputs: Record<string, boolean | number>; feelings: Record<string, number> }) {
  const [open, setOpen] = useState<"in" | "feel" | null>(null);
  const logged = DAILY_INPUTS.filter((k) => inputs[k.key] != null).length + (steps != null ? 1 : 0);
  const total = DAILY_INPUTS.length + 1;
  const rated = FEELINGS.filter((f) => feelings[f.key] != null);
  const top = [...rated].sort((a, b) => feelings[b.key]! - feelings[a.key]!).slice(0, 3);
  const tile = (key: "in" | "feel", title: string, big: string, sub: string, extra: React.ReactNode) => (
    <button onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key} className={`card flex h-[118px] flex-col p-3 text-left ${open === key ? "border-accent" : ""}`}>
      <div className="flex w-full items-center justify-between">
        <span className="text-[13px] font-bold">{title}</span>
        <ChevronDown size={15} className={`text-mute transition ${open === key ? "rotate-180" : ""}`} />
      </div>
      <div className="font-display tabular mt-1 text-[28px] leading-none font-semibold">{big}</div>
      <div className="text-[11px] text-mute">{sub}</div>
      <div className="mt-auto flex w-full gap-1 overflow-hidden">{extra}</div>
    </button>
  );
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {tile("in", "Inputs", `${logged}/${total}`, "logged today", (
          <>
            {steps != null && <span className="shrink-0 bg-raised px-1.5 py-0.5 text-[10px] font-semibold">{steps.toLocaleString()} steps</span>}
            {inputs.loved_one === true && <span className="shrink-0 bg-raised px-1.5 py-0.5 text-[10px] font-semibold">💬</span>}
            {typeof inputs.silence_min === "number" && <span className="shrink-0 bg-raised px-1.5 py-0.5 text-[10px] font-semibold">🤫 {inputs.silence_min}m</span>}
          </>
        ))}
        {tile("feel", "How you feel", rated.length ? `${rated.length}/${FEELINGS.length}` : "–", rated.length ? "rated today" : "tap to rate", (
          <>{top.map((f) => <span key={f.key} className="shrink-0 bg-raised px-1.5 py-0.5 text-[10px] font-semibold">{f.emoji} {feelings[f.key]}</span>)}</>
        ))}
      </div>
      {open === "in" && <DailyInputs day={day} steps={steps} stepsFrom={stepsFrom} values={inputs} />}
      {open === "feel" && <FeelingsCard day={day} values={feelings} />}
    </div>
  );
}
