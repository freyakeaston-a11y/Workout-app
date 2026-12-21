"use client";
import { useState, useTransition } from "react";
import { BookmarkPlus, Check, Footprints } from "lucide-react";
import { setManualSteps } from "@/app/actions/day";
import { saveLoggedMeal } from "@/app/actions/goal";

/** Steps for today: from your ring or watch when synced, otherwise typed in. */
export function StepsForm({ day, steps, from }: { day: string; steps: number | null; from: "device" | "manual" | null }) {
  const [value, setValue] = useState(steps != null && from === "manual" ? String(steps) : "");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <section id="steps" className="card scroll-mt-20 p-4">
      <h2 className="flex items-center gap-1.5 text-[15px] font-bold"><Footprints size={16} className="text-run" /> Steps today</h2>
      {from === "device" ? (
        <p className="mt-1.5 text-[14px]"><span className="tabular font-display text-[26px] font-bold">{steps?.toLocaleString("en-GB")}</span> <span className="text-mute">from your ring or watch</span></p>
      ) : (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const r = await setManualSteps(day, value === "" ? null : Number(value)).catch(() => ({ error: "Couldn't save. Try again." }));
              if ("error" in r && r.error) return setError(r.error);
              setSaved(true);
            });
          }}
        >
          <input inputMode="numeric" className="field flex-1" placeholder="e.g. 8500" value={value} onChange={(e) => { setValue(e.target.value.replace(/\D/g, "")); setSaved(false); }} />
          <button className="btn btn-primary px-5" disabled={pending}>{saved ? <Check size={18} /> : "Save"}</button>
        </form>
      )}
      {error && <p className="mt-2 text-[12px] text-danger">{error}</p>}
    </section>
  );
}

/** Save a meal you've already logged into your saved meals, so it's one tap next time. */
export function SaveMealButton({ id, saved }: { id: string; saved: boolean }) {
  const [done, setDone] = useState(saved);
  const [pending, start] = useTransition();
  if (done) return <span className="flex items-center gap-1 text-[12px] font-semibold text-accent"><Check size={13} /> Saved</span>;
  return (
    <button
      disabled={pending}
      onClick={() => start(async () => { const r = await saveLoggedMeal(id).catch(() => ({ error: "x" })); if (!("error" in r && r.error)) setDone(true); })}
      className="flex h-8 shrink-0 items-center gap-1 border border-line px-2.5 text-[12px] font-semibold text-mute"
    >
      <BookmarkPlus size={13} /> {pending ? "Saving…" : "Save"}
    </button>
  );
}
