"use client";
import { useState, useTransition } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { addGoal, deleteGoal, renameGoal, setGoalParent, setGoalStatus } from "@/app/actions/planner";
import { goalTone } from "@/components/goal-chips";

type Goal = { id: string; title: string; status: "open" | "on_track" | "done"; quarter: number | null; month: number | null; parent_id: string | null };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const NEXT = { open: "on_track", on_track: "done", done: "open" } as const;

function Row({ g, parents }: { g: Goal; parents: Goal[] }) {
  const [, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(g.title);
  const parent = parents.find((p) => p.id === g.parent_id);
  return (
    <li className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${goalTone(g.status)}`}>
      <button aria-label="Change status" onClick={() => start(() => setGoalStatus(g.id, NEXT[g.status]))} className={`flex h-6 w-6 shrink-0 items-center justify-center border ${g.status === "done" ? "border-accent bg-accent text-card" : g.status === "on_track" ? "border-accent/60" : "border-mute/50"}`}>
        {g.status === "done" && <Check size={14} strokeWidth={3} />}
      </button>
      <div className="min-w-0 flex-1">
        {editing ? (
          <form onSubmit={(e) => { e.preventDefault(); setEditing(false); start(() => renameGoal(g.id, text)); }}>
            <input autoFocus className="w-full bg-transparent text-[14px] text-ink outline-none" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => { setEditing(false); if (text !== g.title) start(() => renameGoal(g.id, text)); }} />
          </form>
        ) : (
          <button onClick={() => setEditing(true)} className="block w-full truncate text-left text-[14px] text-ink">{g.title}</button>
        )}
        {g.status === "on_track" && <div className="truncate text-[11px] opacity-80">On track</div>}
      </div>
      {parents.length > 0 && (
        <label className={`relative flex max-w-[42%] shrink-0 items-center px-2 py-0.5 text-[11px] font-semibold ${parent ? "bg-accent/15 text-accent" : "text-mute/80"}`}>
          <span className="truncate">{parent ? `↳ ${parent.title}` : "+ Part of"}</span>
          <select aria-label="Part of which goal" className="absolute inset-0 opacity-0" value={g.parent_id ?? ""} onChange={(e) => start(() => setGoalParent(g.id, e.target.value || null))}>
            <option value="">Not part of a bigger goal</option>
            {parents.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>
      )}
      <button aria-label="Delete" onClick={() => start(() => deleteGoal(g.id))} className="text-mute/70"><Trash2 size={14} /></button>
    </li>
  );
}

function Adder({ year, quarter, month, parents, placeholder }: { year: number; quarter?: number; month?: number; parents: Goal[]; placeholder: string }) {
  const [text, setText] = useState("");
  const [parent, setParent] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="flex gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        start(async () => { await addGoal({ year, quarter: quarter ?? null, month: month ?? null, parent_id: parent || null, title: text }); setText(""); });
      }}
    >
      <input className="field min-w-0 flex-1 py-2 text-[14px]" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} />
      {parents.length > 0 && (
        <select className="field w-24 px-1.5 py-2 text-[12px]" value={parent} onChange={(e) => setParent(e.target.value)} aria-label="Part of">
          <option value="">Part of…</option>
          {parents.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
      )}
      <button disabled={pending} aria-label="Add goal" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-ink"><Plus size={18} /></button>
    </form>
  );
}

export function GoalsBoard({ year, goals, currentQuarter, currentMonth }: { year: number; goals: Goal[]; currentQuarter: number | null; currentMonth: number | null }) {
  const yearly = goals.filter((g) => !g.quarter && !g.month);
  const [openQ, setOpenQ] = useState<number>(currentQuarter ?? 1);
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className="font-display text-[20px] font-bold">{year} goals</h2>
        <ul className="space-y-1.5">{yearly.map((g) => <Row key={g.id} g={g} parents={[]} />)}</ul>
        <Adder year={year} parents={[]} placeholder="A goal for the year" />
      </section>

      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((q) => {
          const qs = goals.filter((g) => g.quarter === q || (g.month && Math.ceil(g.month / 3) === q));
          const doneN = qs.filter((g) => g.status === "done").length;
          return (
            <button key={q} onClick={() => setOpenQ(q)} className={`rounded-lg border py-2 text-center ${openQ === q ? "border-accent bg-accent/12" : "border-line bg-raised"}`}>
              <div className="text-[14px] font-bold">Q{q}{q === currentQuarter ? " ·" : ""}</div>
              <div className="text-[11px] text-mute">{qs.length ? `${doneN}/${qs.length} done` : "Empty"}</div>
            </button>
          );
        })}
      </div>

      {(() => {
        const q = openQ;
        const quarterly = goals.filter((g) => g.quarter === q && !g.month);
        return (
          <section className="space-y-5">
            <div className="space-y-2">
              <h3 className="text-[15px] font-bold">Q{q} goals</h3>
              <ul className="space-y-1.5">{quarterly.map((g) => <Row key={g.id} g={g} parents={yearly} />)}</ul>
              <Adder year={year} quarter={q} parents={yearly} placeholder={`A goal for Q${q}`} />
            </div>
            {[0, 1, 2].map((i) => {
              const m = (q - 1) * 3 + i + 1;
              const monthly = goals.filter((g) => g.month === m);
              return (
                <div key={m} className={`space-y-2 rounded-xl p-3 ${m === currentMonth ? "bg-accent/6 ring-1 ring-accent/40" : "bg-card"}`}>
                  <h4 className="text-[14px] font-bold">{MONTHS[m - 1]}{m === currentMonth ? " · this month" : ""}</h4>
                  <ul className="space-y-1.5">{monthly.map((g) => <Row key={g.id} g={g} parents={[...quarterly, ...yearly]} />)}</ul>
                  <Adder year={year} quarter={q} month={m} parents={[...quarterly, ...yearly]} placeholder={`A goal for ${MONTHS[m - 1]}`} />
                </div>
              );
            })}
          </section>
        );
      })()}
      <p className="text-[12px] text-mute">Tap the circle: open, then on track (pale green), then done (green). Tap a goal to rename it, and its tag to choose the bigger goal it&apos;s part of. This month&apos;s goals show at the top of Me with that tag.</p>
    </div>
  );
}
