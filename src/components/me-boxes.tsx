import Link from "next/link";
import { ChevronRight, Dumbbell } from "lucide-react";
import { SCORE_COLOR } from "@/lib/scores";

export type BoxScores = { sleep: number | null; macros: number | null; activity: number | null; hydration: number | null; readiness: number | null; paused: boolean };

function Ring({ value, color, label }: { value: number | null; color: string; label: string }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative h-[58px] w-[58px]">
        <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90">
          <circle cx="21" cy="21" r={r} fill="none" stroke="var(--color-line)" strokeWidth="3.5" />
          {value != null && <circle cx="21" cy="21" r={r} fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(c * value) / 100} ${c}`} />}
        </svg>
        <span className="tabular font-display absolute inset-0 flex items-center justify-center text-[19px] font-bold">{value ?? "–"}</span>
      </div>
      <span className="text-[11px] font-semibold text-mute">{label}</span>
    </div>
  );
}

/** Today's four scores in a row; tap for the health summary. */
export function ScoreRings({ s }: { s: BoxScores }) {
  return (
    <Link href="/summary" className="card block px-2 pt-3 pb-2.5">
      <div className="mb-1.5 flex items-baseline justify-between px-2">
        <span className="text-[13px] font-bold">Today</span>
        <span className="flex items-center gap-1 text-[11px] text-mute">
          {s.readiness != null && <span className="tabular">Readiness {s.readiness} ·</span>} Health summary <ChevronRight size={12} />
        </span>
      </div>
      {s.paused ? (
        <p className="py-5 text-center text-[13px] text-mute">Scores paused today</p>
      ) : (
        <div className="grid grid-cols-4">
          <Ring value={s.sleep} color={SCORE_COLOR.sleep} label="Sleep" />
          <Ring value={s.macros} color={SCORE_COLOR.macros} label="Macros" />
          <Ring value={s.activity} color={SCORE_COLOR.activity} label="Activity" />
          <Ring value={s.hydration} color={SCORE_COLOR.hydration} label="Water" />
        </div>
      )}
    </Link>
  );
}

export type PlanLine = { label: string; title: string | null; state: "done" | "planned" | "suggested" | "out" | "none" };

/** Square box: breakfast, lunch, dinner and workout at a glance. */
export function DayPlanBox({ lines, extra }: { lines: PlanLine[]; extra?: string | null }) {
  const dot = { done: "bg-accent", planned: "bg-meal", suggested: "border border-meal bg-transparent", out: "bg-[#d895a8]", none: "bg-line" } as const;
  return (
    <div className="flex flex-col gap-2">
      <Link href="/plan" className="card flex h-[236px] flex-col overflow-hidden p-3">
        <span className="text-[13px] font-bold">Plan</span>
        <ul className="mt-1.5 flex flex-1 flex-col justify-around">
          {lines.map((l) => (
            <li key={l.label} className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-mute uppercase">
                {l.label === "Workout" ? <Dumbbell size={10} /> : <span className={`h-1.5 w-1.5 rounded-full ${dot[l.state]}`} />}
                {l.label}
              </div>
              <div className={`truncate text-[13px] leading-tight ${l.state === "none" ? "text-mute/70" : l.state === "suggested" ? "text-ink/70 italic" : "font-semibold"}`}>
                {l.title ?? (l.label === "Workout" ? "Rest or free" : "Not planned")}
              </div>
            </li>
          ))}
        </ul>
        {extra && <div className="truncate text-[11px] text-mute">{extra}</div>}
      </Link>
      <Link href="/plan" className="flex h-10 items-center justify-center gap-1 rounded-xl bg-raised text-[13px] font-semibold">Day plan <ChevronRight size={15} /></Link>
    </div>
  );
}
