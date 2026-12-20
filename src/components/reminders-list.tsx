"use client";
import { useState, useTransition } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { completeReminder, deleteReminder, saveReminder } from "@/app/actions/planner";

type R = { id: string; title: string; every_n: number; every_unit: string; next_due: string; lead_days: number; last_done: string | null };
const EXAMPLES = [
  { title: "Book a pedicure", every_n: 3, every_unit: "month", lead_days: 7 },
  { title: "Book the dentist", every_n: 1, every_unit: "year", lead_days: 21 },
  { title: "Start prepping accounts", every_n: 1, every_unit: "year", lead_days: 30 },
  { title: "Do taxes", every_n: 1, every_unit: "year", lead_days: 30 },
  { title: "Eye test", every_n: 2, every_unit: "year", lead_days: 21 },
  { title: "Haircut", every_n: 8, every_unit: "week", lead_days: 7 },
];
const unitLabel = (n: number, u: string) => (n === 1 ? `Every ${u}` : `Every ${n} ${u}s`);
const fmt = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function Form({ initial, today, onDone }: { initial?: Partial<R>; today: string; onDone: () => void }) {
  const [f, setF] = useState({ title: initial?.title ?? "", every_n: String(initial?.every_n ?? 1), every_unit: initial?.every_unit ?? "year", next_due: initial?.next_due ?? today, lead_days: String(initial?.lead_days ?? 14) });
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-2.5 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveReminder({ id: initial?.id, title: f.title, every_n: Number(f.every_n), every_unit: f.every_unit, next_due: f.next_due, lead_days: Number(f.lead_days) });
          if ("error" in r) return setError(r.error ?? "Couldn't save");
          onDone();
        });
      }}
    >
      <input className="field" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Book the dentist" />
      <div className="grid grid-cols-[1fr_1.4fr] gap-2">
        <label className="text-[11px] text-mute">Every<input className="field tabular mt-1" inputMode="numeric" value={f.every_n} onChange={(e) => setF({ ...f, every_n: e.target.value })} /></label>
        <label className="text-[11px] text-mute">
          &nbsp;
          <select className="field mt-1" value={f.every_unit} onChange={(e) => setF({ ...f, every_unit: e.target.value })}>
            <option value="week">weeks</option>
            <option value="month">months</option>
            <option value="year">years</option>
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[11px] text-mute">Next due<input type="date" className="field mt-1" value={f.next_due} onChange={(e) => setF({ ...f, next_due: e.target.value })} /></label>
        <label className="text-[11px] text-mute">Remind me (days before)<input className="field tabular mt-1" inputMode="numeric" value={f.lead_days} onChange={(e) => setF({ ...f, lead_days: e.target.value })} /></label>
      </div>
      {error && <p className="text-[13px] text-danger">{error}</p>}
      <div className="flex gap-2">
        <button className="btn btn-primary min-h-11 flex-1" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        <button type="button" className="btn btn-ghost min-h-11" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

export function RemindersList({ items, today }: { items: R[]; today: string }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [preset, setPreset] = useState<Partial<R> | undefined>();
  const [, start] = useTransition();
  return (
    <div className="space-y-4">
      <div className="card overflow-hidden">
        <ul className="divide-y divide-line">
          {items.map((r) =>
            editing === r.id ? (
              <li key={r.id}><Form initial={r} today={today} onDone={() => setEditing(null)} /></li>
            ) : (
              <li key={r.id} className="flex items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold">{r.title}</div>
                  <div className="text-[12px] text-mute">{unitLabel(r.every_n, r.every_unit)} · next {fmt(r.next_due)} · reminds {r.lead_days} days before</div>
                </div>
                <button className="chip min-h-8 px-2.5 text-[12px]" onClick={() => start(() => completeReminder(r.id, today))}>Done</button>
                <button aria-label="Edit" className="p-1.5 text-mute" onClick={() => setEditing(r.id)}><Pencil size={15} /></button>
                <button aria-label="Delete" className="p-1.5 text-mute" onClick={() => start(() => deleteReminder(r.id))}><Trash2 size={15} /></button>
              </li>
            ),
          )}
        </ul>
        {editing === "new" ? (
          <div className={items.length ? "border-t border-line" : ""}><Form initial={preset} today={today} onDone={() => { setEditing(null); setPreset(undefined); }} /></div>
        ) : (
          <button className={`flex h-12 w-full items-center justify-center gap-1.5 text-[14px] font-semibold text-mute ${items.length ? "border-t border-line" : ""}`} onClick={() => { setPreset(undefined); setEditing("new"); }}>
            <Plus size={16} /> Add a reminder
          </button>
        )}
      </div>
      <div>
        <div className="mb-1.5 text-[12px] font-semibold text-mute">Ideas</div>
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.filter((e) => !items.some((i) => i.title.toLowerCase() === e.title.toLowerCase())).map((e) => (
            <button key={e.title} className="chip min-h-8 px-2.5 text-[12px]" onClick={() => { setPreset(e); setEditing("new"); }}>+ {e.title}</button>
          ))}
        </div>
      </div>
      <p className="text-[12px] text-mute">Each reminder shows at the top of Me from its &quot;remind me&quot; day until you tap Done, and sends one notification. Done moves it on by its repeat, counted from today.</p>
    </div>
  );
}
