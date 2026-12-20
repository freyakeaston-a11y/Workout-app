import Link from "next/link";
import { ChevronRight, Dumbbell } from "lucide-react";
import { SCORE_COLOR } from "@/lib/scores";

function MiniRing({ value, color, label }: { value: number | null; color: string; label: string }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative h-[46px] w-[46px]">
        <svg viewBox="0 0 38 38" className="h-full w-full -rotate-90">
          <circle cx="19" cy="19" r={r} fill="none" stroke="var(--color-line)" strokeWidth="4" />
          {value != null && <circle cx="19" cy="19" r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(c * value) / 100} ${c}`} />}
        </svg>
        <span className="tabular absolute inset-0 flex items-center justify-center text-[13px] font-bold">{value ?? "–"}</span>
      </div>
      <span className="text-[11px] text-mute">{label}</span>
    </div>
  );
}

export type BoxScores = { sleep: number | null; macros: number | null; activity: number | null; hydration: number | null; readiness: number | null; paused: boolean };

/** Square box: today's sleep, macros, activity and hydration. */
export function TodayScoresBox({ s }: { s: BoxScores }) {
  return (
    <div className="flex flex-col gap-2">
      <Link href="/summary" className="card flex h-[236px] flex-col overflow-hidden p-3">
        <div className="flex items-baseline justify-between">
          <span className="text-[13px] font-bold">Today</span>
          {s.readiness != null && <span className="tabular text-[11px] text-mute">Ready {s.readiness}</span>}
        </div>
        {s.paused ? (
          <p className="m-auto text-center text-[12px] text-mute">Scores paused today</p>
        ) : (
          <div className="grid flex-1 grid-cols-2 place-items-center">
            <MiniRing value={s.sleep} color={SCORE_COLOR.sleep} label="Sleep" />
            <MiniRing value={s.macros} color={SCORE_COLOR.macros} label="Macros" />
            <MiniRing value={s.activity} color={SCORE_COLOR.activity} label="Activity" />
            <MiniRing value={s.hydration} color={SCORE_COLOR.hydration} label="Water" />
          </div>
        )}
      </Link>
      <Link href="/summary" className="flex h-10 items-center justify-center gap-1 rounded-xl bg-raised text-[13px] font-semibold">Health summary <ChevronRight size={15} /></Link>
    </div>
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
