import { Dumbbell, Footprints, Moon, Waves } from "lucide-react";
import { WEEKDAYS } from "@/lib/types";
import { colorOf } from "@/lib/colors";

export type ScheduleRow = { id: string; weekday: number; kind: string; label: string | null; template: { name: string; color: string } | null };

const KIND = {
  workout: { icon: Dumbbell, color: "var(--color-lift)" },
  run: { icon: Footprints, color: "var(--color-run)" },
  swim: { icon: Waves, color: "var(--color-swim)" },
  rest: { icon: Moon, color: "var(--color-mute)" },
} as const;

export function itemName(s: ScheduleRow) {
  return s.template?.name ?? s.label ?? (s.kind === "rest" ? "Rest" : s.kind[0]!.toUpperCase() + s.kind.slice(1));
}

/** Read-only week, used for friends' schedules and as the base of the editor. */
export function WeekView({ items, today, done, action }: { items: ScheduleRow[]; today: number; done?: Set<number>; action?: (day: number, item?: ScheduleRow) => React.ReactNode }) {
  return (
    <ol className="space-y-2">
      {WEEKDAYS.map((d, day) => {
        const list = items.filter((i) => i.weekday === day);
        return (
          <li key={d} className={`card flex items-start gap-3 p-3 ${day === today ? "ring-1 ring-accent/60" : ""}`}>
            <div className="w-12 shrink-0 pt-2">
              <div className={`font-display text-[17px] font-bold ${day === today ? "text-accent" : ""}`}>{d}</div>
              {done?.has(day) && <div className="text-[11px] text-accent">Done</div>}
            </div>
            <div className="flex min-h-11 flex-1 flex-wrap items-center gap-2">
              {list.length === 0 && <span className="text-[14px] text-mute">Nothing planned</span>}
              {list.map((s) => {
                const k = KIND[s.kind as keyof typeof KIND] ?? KIND.workout;
                const Icon = k.icon;
                const color = s.template ? colorOf(s.template.color) : k.color;
                return (
                  <span key={s.id} className="flex h-9 items-center gap-1.5 rounded-full pr-1 pl-3 text-[14px] font-semibold" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
                    <Icon size={15} /> {itemName(s)}
                    {action ? action(day, s) : <span className="w-2" />}
                  </span>
                );
              })}
              {action?.(day)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
