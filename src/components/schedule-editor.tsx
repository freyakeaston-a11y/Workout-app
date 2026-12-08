"use client";
import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { addScheduleItem, removeScheduleItem } from "@/app/actions/plan";
import { WEEKDAYS } from "@/lib/types";
import { colorOf } from "@/lib/colors";
import { itemName, type ScheduleRow } from "@/components/week-view";
import { Dumbbell, Footprints, Moon, Waves } from "lucide-react";

const KIND = {
  workout: { icon: Dumbbell, color: "var(--color-lift)" },
  run: { icon: Footprints, color: "var(--color-run)" },
  swim: { icon: Waves, color: "var(--color-swim)" },
  rest: { icon: Moon, color: "var(--color-mute)" },
} as const;

export function ScheduleEditor({ items, today, done, templates }: { items: ScheduleRow[]; today: number; done: number[]; templates: { id: string; name: string }[] }) {
  const [pickerDay, setPickerDay] = useState<number | null>(null);
  const [, start] = useTransition();
  const add = (kind: string, templateId: string | null = null) => {
    const day = pickerDay!;
    setPickerDay(null);
    start(() => addScheduleItem(day, kind, templateId, ""));
  };
  return (
    <>
      <ol className="space-y-2">
        {WEEKDAYS.map((d, day) => {
          const list = items.filter((i) => i.weekday === day);
          return (
            <li key={d} className={`card flex items-start gap-3 p-3 ${day === today ? "ring-1 ring-accent/60" : ""}`}>
              <div className="w-12 shrink-0 pt-2">
                <div className={`font-display text-[17px] font-bold ${day === today ? "text-accent" : ""}`}>{d}</div>
                {done.includes(day) && <div className="text-[11px] text-accent">Done</div>}
              </div>
              <div className="flex min-h-11 flex-1 flex-wrap items-center gap-2">
                {list.map((s) => {
                  const k = KIND[s.kind as keyof typeof KIND] ?? KIND.workout;
                  const Icon = k.icon;
                  const color = s.template ? colorOf(s.template.color) : k.color;
                  return (
                    <span key={s.id} className="flex h-9 items-center gap-1.5 rounded-full pl-3 text-[14px] font-semibold" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
                      <Icon size={15} /> {itemName(s)}
                      <button aria-label={`Remove ${itemName(s)}`} className="flex h-9 w-8 items-center justify-center opacity-70" onClick={() => start(() => removeScheduleItem(s.id))}>
                        <X size={14} />
                      </button>
                    </span>
                  );
                })}
                <button aria-label={`Add to ${d}`} onClick={() => setPickerDay(day)} className="flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-line text-mute">
                  <Plus size={16} />
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      {pickerDay !== null && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/60" onClick={() => setPickerDay(null)}>
          <div className="card mx-auto w-full max-w-[520px] rounded-b-none p-5 pb-[calc(env(safe-area-inset-bottom)+20px)]" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display mb-4 text-[20px] font-bold">Add to {WEEKDAYS[pickerDay]}</h3>
            {templates.length > 0 && <div className="mb-2 text-[12px] text-mute">Your workouts</div>}
            <div className="mb-4 flex flex-wrap gap-2">
              {templates.map((t) => (
                <button key={t.id} onClick={() => add("workout", t.id)} className="h-11 rounded-full bg-raised px-4 text-[15px] font-semibold">
                  {t.name}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button onClick={() => add("run")} className="h-12 rounded-2xl bg-run/15 font-semibold text-run">Run</button>
              <button onClick={() => add("swim")} className="h-12 rounded-2xl bg-swim/15 font-semibold text-swim">Swim</button>
              <button onClick={() => add("rest")} className="h-12 rounded-2xl bg-raised font-semibold text-mute">Rest</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
