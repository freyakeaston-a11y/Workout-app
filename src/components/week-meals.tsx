import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import type { DayView } from "@/lib/macros";

const SLOT_ORDER = ["breakfast", "lunch", "dinner", "snack"];

/** The week's meals, day by day, with totals against your targets. Tap a day to plan it. */
export function WeekMeals({ week, todayKey, editable }: { week: DayView[]; todayKey: string; editable: boolean }) {
  return (
    <ul className="card divide-y divide-line">
      {week.map((d, i) => {
        const label = new Date(d.day + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric" });
        const meals = [...d.meals].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
        const inner = (
          <div className={`flex items-start gap-3 px-4 py-3 ${d.day === todayKey ? "bg-accent/6" : ""}`}>
            <span className={`w-14 shrink-0 text-[13px] font-semibold ${d.day === todayKey ? "text-accent" : ""}`}>{d.day === todayKey ? "Today" : label}</span>
            <div className="min-w-0 flex-1">
              {meals.length === 0 ? (
                <span className="text-[13px] text-mute">{editable ? "Nothing planned" : "No meals"}</span>
              ) : (
                <ul className="space-y-0.5">
                  {meals.map((m) => (
                    <li key={m.id} className="truncate text-[13px]">
                      <span className="text-mute capitalize">{m.slot}:</span> {m.title}
                    </li>
                  ))}
                </ul>
              )}
              {d.meals.length > 0 && (
                <div className="tabular mt-1 text-[11px] text-mute">
                  {d.totals.kcal}
                  {d.targets.kcal ? ` / ${d.targets.kcal}` : ""} kcal · P {d.totals.protein_g}g{d.hit ? " · on target" : ""}
                </div>
              )}
            </div>
            {editable && (meals.length ? <ChevronRight size={16} className="mt-0.5 shrink-0 text-mute" /> : <Plus size={16} className="mt-0.5 shrink-0 text-mute" />)}
          </div>
        );
        return <li key={d.day + i}>{editable ? <Link href={`/food?day=${d.day}`}>{inner}</Link> : inner}</li>;
      })}
    </ul>
  );
}
