"use client";
import { useOptimistic, useTransition } from "react";
import { Droplet, Undo2 } from "lucide-react";
import { addWater, removeWater } from "@/app/actions/day";

export function WaterTracker({ logs, goal, glasses, at }: { logs: { id: string; ml: number }[]; goal: number; glasses: number[]; at?: string }) {
  const [, start] = useTransition();
  const [items, update] = useOptimistic(logs, (cur, change: { add?: number; remove?: string }) =>
    change.add ? [...cur, { id: `tmp-${cur.length}`, ml: change.add }] : cur.filter((x) => x.id !== change.remove),
  );
  const total = items.reduce((n, x) => n + x.ml, 0);
  const pct = Math.min(100, Math.round((100 * total) / goal));
  const last = logs[logs.length - 1];
  return (
    <section className="card p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="flex items-center gap-1.5 text-[15px] font-bold"><Droplet size={16} className="text-swim" /> Water</h2>
        <span className="tabular text-[13px] text-mute"><span className="font-bold text-ink">{Number((total / 1000).toFixed(2))} L</span> of {(goal / 1000).toFixed(1)} L</span>
      </div>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full bg-swim transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-3 flex gap-2">
        {glasses.map((g) => (
          <button key={g} onClick={() => start(async () => { update({ add: g }); await addWater(g, at); })} className="chip flex-1 justify-center active:scale-95">
            + {g >= 1000 ? `${g / 1000} L` : `${g} ml`}
          </button>
        ))}
        {last && (
          <button aria-label="Undo last glass" onClick={() => start(async () => { update({ remove: last.id }); await removeWater(last.id); })} className="chip px-3">
            <Undo2 size={15} />
          </button>
        )}
      </div>
    </section>
  );
}
