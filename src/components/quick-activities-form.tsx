"use client";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { saveQuickActivities } from "@/app/actions/goal";

/** Which small buttons sit around Activity in the + menu (up to five). */
export function QuickActivitiesForm({ options, current }: { options: { key: string; label: string }[]; current: string[] }) {
  const [picked, setPicked] = useState(current);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toggle = (k: string) => {
    setMsg(null);
    setPicked((xs) => (xs.includes(k) ? xs.filter((x) => x !== k) : xs.length >= 5 ? xs : [...xs, k]));
  };
  return (
    <div className="card space-y-3 p-4">
      <p className="text-[13px] text-mute">Pick up to five. They show in this order around Activity when you tap +.</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const i = picked.indexOf(o.key);
          return (
            <button key={o.key} type="button" aria-pressed={i >= 0} onClick={() => toggle(o.key)} className={`chip ${i >= 0 ? "chip-on" : ""} ${i < 0 && picked.length >= 5 ? "opacity-40" : ""}`}>
              {i >= 0 && <span className="tabular text-[11px] text-accent">{i + 1}</span>} {o.label}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-3">
        <button type="button" disabled={pending} onClick={() => start(async () => { const r = await saveQuickActivities(picked).catch(() => ({ error: "Couldn't save. Try again." })); setMsg("error" in r && r.error ? r.error : "Saved"); })} className="btn btn-primary px-5">
          {pending ? "Saving…" : "Save"}
        </button>
        {msg && <span className={`flex items-center gap-1 text-[13px] ${msg === "Saved" ? "text-accent" : "text-danger"}`}>{msg === "Saved" && <Check size={14} />}{msg}</span>}
      </div>
    </div>
  );
}
