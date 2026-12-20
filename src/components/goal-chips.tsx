"use client";
import { useOptimistic, useTransition } from "react";
import { Check } from "lucide-react";
import { setGoalStatus } from "@/app/actions/planner";

type G = { id: string; title: string; status: "open" | "on_track" | "done"; tag?: string | null };
const NEXT: Record<G["status"], G["status"]> = { open: "on_track", on_track: "done", done: "open" };

export const goalTone = (s: G["status"]) =>
  s === "done" ? "border-accent bg-accent/25 text-ink" : s === "on_track" ? "border-accent/40 bg-accent/10 text-ink" : "border-line bg-card text-mute";

/** This month's goals as small chips. Tap: open, then on track (pale green), then done (green). */
export function GoalChips({ goals }: { goals: G[] }) {
  const [, start] = useTransition();
  const [items, set] = useOptimistic(goals, (cur, ch: { id: string; status: G["status"] }) => cur.map((g) => (g.id === ch.id ? { ...g, status: ch.status } : g)));
  return (
    <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
      {items.map((g) => (
        <button
          key={g.id}
          onClick={() => start(async () => { const s = NEXT[g.status]; set({ id: g.id, status: s }); await setGoalStatus(g.id, s); })}
          className={`flex h-8 shrink-0 items-center gap-1 border px-3 text-[12px] font-semibold ${goalTone(g.status)}`}
        >
          {g.status === "done" && <Check size={13} />}
          {g.title}
          {g.tag && <span className="ml-0.5 max-w-[90px] truncate bg-bg/60 px-1.5 py-px text-[9px] font-bold tracking-wide uppercase opacity-80">{g.tag}</span>}
        </button>
      ))}
    </div>
  );
}
