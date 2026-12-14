"use client";
import { useState, useTransition } from "react";
import { setFun } from "@/app/actions/day";

const FACES = ["😞", "😕", "🙂", "😄", "🤩"];

export function FunPicker({ day, value, label }: { day: string; value: number | null; label: string }) {
  const [v, setV] = useState(value);
  const [, start] = useTransition();
  return (
    <section className="card p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-bold">{label}</h2>
        <span className="text-[12px] text-mute">Fun score</span>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-2">
        {FACES.map((f, i) => (
          <button
            key={f}
            aria-label={`${i + 1} of 5`}
            aria-pressed={v === i + 1}
            onClick={() => { const next = v === i + 1 ? null : i + 1; setV(next); start(() => setFun(day, next).then(() => undefined)); }}
            className={`flex h-12 items-center justify-center rounded-lg border text-[24px] transition active:scale-95 ${v === i + 1 ? "border-accent bg-accent/15" : "border-line bg-raised"} ${v && v !== i + 1 ? "opacity-45" : ""}`}
          >
            {f}
          </button>
        ))}
      </div>
    </section>
  );
}
