"use client";
import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type MacroDay = {
  day: string;
  totals: { kcal: number; protein_g: number; carbs_g: number; fat_g: number; fibre_g: number };
  targets: { kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fibre_g: number | null };
  meals: string[];
  hit: boolean;
  logged: boolean;
};

const BARS = [
  { key: "protein_g", label: "Protein", color: "var(--color-run)" },
  { key: "carbs_g", label: "Carbs", color: "var(--color-meal)" },
  { key: "fat_g", label: "Fat", color: "var(--color-lift)" },
  { key: "fibre_g", label: "Fibre", color: "var(--color-accent)" },
] as const;

function dayLabel(day: string, today: string) {
  const diff = Math.round((Date.parse(today) - Date.parse(day)) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/** Where you are with the day's macros; arrows step back through earlier days without a reload. */
export function MacrosWidget({ days, today }: { days: MacroDay[]; today: string }) {
  const [i, setI] = useState(days.length - 1);
  const d = days[i]!;
  const kcalPct = d.targets.kcal ? Math.min(100, (100 * d.totals.kcal) / d.targets.kcal) : null;
  const left = d.targets.kcal ? d.targets.kcal - d.totals.kcal : null;
  return (
    <section className="card p-4">
      <div className="flex items-center gap-2">
        <button aria-label="Day before" disabled={i === 0} onClick={() => setI(i - 1)} className="flex h-8 w-8 items-center justify-center bg-raised disabled:opacity-30">
          <ChevronLeft size={17} />
        </button>
        <div className="flex-1 text-center">
          <div className="text-[13px] font-bold">Macros · {dayLabel(d.day, today)}</div>
          {d.hit && <div className="text-[11px] font-semibold text-accent">Hit every target</div>}
        </div>
        <button aria-label="Day after" disabled={i === days.length - 1} onClick={() => setI(i + 1)} className="flex h-8 w-8 items-center justify-center bg-raised disabled:opacity-30">
          <ChevronRight size={17} />
        </button>
      </div>

      <div className="mt-3 flex items-end justify-between">
        <div>
          <span className="font-display tabular text-[34px] leading-none font-bold">{d.logged ? d.totals.kcal.toLocaleString("en-GB") : "–"}</span>
          <span className="ml-1 text-[13px] text-mute">{d.targets.kcal ? `/ ${d.targets.kcal.toLocaleString("en-GB")} kcal` : "kcal"}</span>
        </div>
        <span className="tabular text-[12px] text-mute">
          {!d.logged ? "Nothing logged" : left == null ? "" : left >= 0 ? `${left.toLocaleString("en-GB")} left` : `${(-left).toLocaleString("en-GB")} over`}
        </span>
      </div>
      {kcalPct != null && (
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-raised">
          <div className="h-full rounded-full bg-ink" style={{ width: `${d.logged ? kcalPct : 0}%` }} />
        </div>
      )}

      <div className="mt-4 grid grid-cols-4 gap-3">
        {BARS.map((b) => {
          const v = d.totals[b.key];
          const t = d.targets[b.key];
          const pct = t ? Math.min(100, (100 * v) / t) : 0;
          return (
            <div key={b.key}>
              <div className="text-[11px] font-semibold text-mute">{b.label}</div>
              <div className="tabular text-[15px] font-bold">
                {d.logged ? Math.round(v) : "–"}
                <span className="text-[11px] font-normal text-mute">{t ? `/${t}g` : "g"}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-raised">
                <div className="h-full rounded-full" style={{ width: `${d.logged ? pct : 0}%`, background: b.color }} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="min-w-0 flex-1 truncate text-[12px] text-mute">{d.meals.length ? d.meals.join(" · ") : "No meals yet"}</p>
        <Link href={`/food?day=${d.day}`} className="shrink-0 text-[12px] font-semibold text-accent">Open day</Link>
      </div>
    </section>
  );
}
