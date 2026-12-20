"use client";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { saveCheckin } from "@/app/actions/planner";

const SCALES = [
  { key: "fun", label: "Fun", faces: ["😞", "😕", "🙂", "😄", "🤩"] },
  { key: "energy", label: "Energy", faces: ["🪫", "😴", "😐", "⚡", "🚀"] },
  { key: "anxiety", label: "Anxiety", faces: ["😌", "🙂", "😐", "😟", "😰"] },
] as const;
type Key = (typeof SCALES)[number]["key"];

export function CheckinCard({
  day,
  title,
  hint,
  initial,
  inputOptions,
  outputOptions,
  startOpen = true,
}: {
  day: string;
  title: string;
  hint?: string;
  initial: { fun: number | null; energy: number | null; anxiety: number | null; inputs: string[]; outputs: string[]; done: boolean };
  inputOptions: string[];
  outputOptions: string[];
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen && !initial.done);
  const [v, setV] = useState<Record<Key, number | null>>({ fun: initial.fun, energy: initial.energy, anxiety: initial.anxiety });
  const [inputs, setInputs] = useState(initial.inputs);
  const [outputs, setOutputs] = useState(initial.outputs);
  const [done, setDone] = useState(initial.done);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toggle = (list: string[], set: (x: string[]) => void, x: string) => set(list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="card flex w-full items-center gap-3 p-4 text-left">
        <span className={`flex h-8 w-8 items-center justify-center rounded-full ${done ? "bg-accent text-accent-ink" : "bg-raised text-mute"}`}><Check size={16} /></span>
        <span className="flex-1">
          <span className="block text-[15px] font-bold">{title}</span>
          <span className="block text-[12px] text-mute">{done ? "Done. Tap to change." : (hint ?? "Takes 20 seconds")}</span>
        </span>
      </button>
    );

  return (
    <section className="card space-y-4 p-4">
      <div>
        <h2 className="text-[15px] font-bold">{title}</h2>
        {hint && <p className="text-[12px] text-mute">{hint}</p>}
      </div>
      {SCALES.map((sc) => (
        <div key={sc.key}>
          <div className="mb-1.5 text-[12px] font-semibold text-mute">{sc.label}</div>
          <div className="grid grid-cols-5 gap-1.5">
            {sc.faces.map((f, i) => {
              const on = v[sc.key] === i + 1;
              return (
                <button
                  key={f}
                  aria-label={`${sc.label} ${i + 1} of 5`}
                  aria-pressed={on}
                  onClick={() => setV({ ...v, [sc.key]: on ? null : i + 1 })}
                  className={`flex h-11 items-center justify-center rounded-lg border text-[21px] ${on ? "border-accent bg-accent/15" : "border-line bg-raised"} ${v[sc.key] && !on ? "opacity-40" : ""}`}
                >
                  {f}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div>
        <div className="mb-1.5 text-[12px] font-semibold text-mute">What did you do?</div>
        <div className="flex flex-wrap gap-1.5">
          {inputOptions.map((x) => (
            <button key={x} onClick={() => toggle(inputs, setInputs, x)} className={`chip min-h-8 px-2.5 text-[12px] ${inputs.includes(x) ? "chip-on" : ""}`}>{x}</button>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1.5 text-[12px] font-semibold text-mute">How did you feel?</div>
        <div className="flex flex-wrap gap-1.5">
          {outputOptions.map((x) => (
            <button key={x} onClick={() => toggle(outputs, setOutputs, x)} className={`chip min-h-8 px-2.5 text-[12px] ${outputs.includes(x) ? "chip-on" : ""}`}>{x}</button>
          ))}
        </div>
      </div>
      {error && <p className="text-[13px] text-danger">{error}</p>}
      <button
        className="btn btn-primary min-h-11 w-full"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await saveCheckin(day, { ...v, inputs, outputs });
            if ("error" in r) return setError(r.error ?? "Couldn't save");
            setDone(true);
            setOpen(false);
          })
        }
      >
        {pending ? "Saving…" : "Save check-in"}
      </button>
    </section>
  );
}
