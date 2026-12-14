"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Bookmark, Check, Pencil, Plus, X } from "lucide-react";
import { logSavedMeal, removeMeal, saveDayTotals, setSkipped } from "@/app/actions/food";
import type { DayView } from "@/lib/macros";
import type { Macros, MealSlot } from "@/lib/types";

type Saved = { id: string; name: string } & Macros;

const KEYS = [
  ["kcal", "Calories", "kcal"],
  ["protein_g", "Protein", "g"],
  ["carbs_g", "Carbs", "g"],
  ["fat_g", "Fat", "g"],
  ["fibre_g", "Fibre", "g"],
] as const;
const SLOTS: { slot: MealSlot; label: string; main: boolean }[] = [
  { slot: "breakfast", label: "Breakfast", main: true },
  { slot: "lunch", label: "Lunch", main: true },
  { slot: "dinner", label: "Dinner", main: true },
  { slot: "snack", label: "Snacks", main: false },
];

function tone(value: number, target: number | null, minimum = false) {
  if (target == null) return "var(--color-ink)";
  const r = value / target;
  if (minimum) return r >= 0.9 ? "var(--color-accent)" : "var(--color-meal)";
  if (Math.abs(1 - r) <= 0.1) return "var(--color-accent)";
  return r < 1 ? "var(--color-meal)" : "var(--color-danger)";
}

export function FoodDay({ view, saved }: { view: DayView; saved: Saved[] }) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [picker, setPicker] = useState<MealSlot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ error?: string } | { ok: boolean } | void>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r && "error" in r && r.error) setError(r.error);
    });

  const status = view.hit
    ? view.posted
      ? "On target. Posted to your feed."
      : "On target."
    : view.complete
      ? "Day complete, but not on target."
      : `Log or skip ${["breakfast", "lunch", "dinner"].filter((s) => !view.skipped.includes(s) && !view.meals.some((m) => m.slot === s)).join(", ")} to finish the day.`;

  return (
    <div className="space-y-4">
      <section className="card p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-[13px] font-semibold">Today&apos;s macros</div>
            <div className="text-[12px] text-mute">{view.override ? "Edited by you" : "Filled in from your meals"}</div>
          </div>
          {!editing && (
            <button
              className="flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[13px] font-semibold"
              onClick={() => {
                setDraft(Object.fromEntries(KEYS.map(([k]) => [k, String(view.totals[k])])));
                setEditing(true);
              }}
            >
              <Pencil size={14} /> Edit
            </button>
          )}
        </div>

        {editing ? (
          <div className="space-y-3">
            <div className="grid grid-cols-5 gap-1.5">
              {KEYS.map(([k, l]) => (
                <label key={k} className="text-[11px] text-mute">
                  {l}
                  <input className="field tabular mt-1 px-2 text-center" inputMode="numeric" value={draft[k] ?? ""} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <button className="btn btn-primary flex-1" disabled={pending} onClick={() => run(async () => { const r = await saveDayTotals(view.day, draft); setEditing(false); return r; })}>Save</button>
              {view.override && <button className="btn btn-ghost" disabled={pending} onClick={() => run(async () => { const r = await saveDayTotals(view.day, null); setEditing(false); return r; })}>Use meals</button>}
              <button className="btn btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {KEYS.map(([k, l, unit]) => {
              const v = view.totals[k];
              const t = view.targets[k];
              const pct = t ? Math.min(100, (v / t) * 100) : 0;
              return (
                <div key={k}>
                  <div className="flex items-baseline justify-between text-[14px]">
                    <span className="text-mute">{l}</span>
                    <span className="tabular font-semibold">
                      <span style={{ color: tone(v, t, k === "fibre_g") }}>{v}</span>
                      {t != null && <span className="text-mute"> / {t}</span>} {unit}
                    </span>
                  </div>
                  {t != null && (
                    <div className="mt-1.5 h-1.5 rounded-full bg-raised">
                      <div className="h-1.5 rounded-full transition-all" style={{ width: `${pct}%`, background: tone(v, t, k === "fibre_g") }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <p className={`mt-4 rounded-lg px-3 py-2 text-[13px] ${view.hit ? "bg-accent/12 text-accent" : "bg-raised text-mute"}`}>{status}</p>
      </section>

      {error && <p className="rounded-lg bg-danger/15 px-4 py-3 text-[14px] text-danger">{error}</p>}

      {SLOTS.map(({ slot, label, main }) => {
        const meals = view.meals.filter((m) => m.slot === slot);
        const skipped = view.skipped.includes(slot);
        return (
          <section key={slot} className="card p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold">{label}</h3>
              {main && meals.length === 0 && (
                <button
                  disabled={pending}
                  onClick={() => run(() => setSkipped(view.day, slot, !skipped))}
                  className={`flex h-8 items-center gap-1 rounded-full px-3 text-[12px] font-semibold ${skipped ? "bg-ink text-bg" : "border border-line text-mute"}`}
                >
                  {skipped && <Check size={13} strokeWidth={3} />} {skipped ? "Skipped" : "Skip"}
                </button>
              )}
            </div>
            {meals.length > 0 && (
              <ul className="mt-2 divide-y divide-line">
                {meals.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 py-2">
                    <Link href={`/activity/${m.id}`} className="min-w-0 flex-1">
                      <div className="truncate text-[14px]">{m.title}</div>
                      <div className="tabular text-[12px] text-mute">{m.kcal} kcal · P {m.protein_g} · C {m.carbs_g} · F {m.fat_g} · Fi {m.fibre_g}</div>
                    </Link>
                    <button aria-label={`Remove ${m.title}`} disabled={pending} onClick={() => run(() => removeMeal(m.id, view.day))} className="flex h-8 w-8 items-center justify-center rounded-full text-mute active:bg-raised">
                      <X size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {!skipped && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Link href={`/log/meal?slot=${slot}&day=${view.day}`} className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-raised text-[13px] font-semibold">
                  <Plus size={15} /> Log new
                </Link>
                <button onClick={() => setPicker(picker === slot ? null : slot)} className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-raised text-[13px] font-semibold">
                  <Bookmark size={15} /> Saved meal
                </button>
              </div>
            )}
            {picker === slot && (
              <div className="mt-2 rounded-lg border border-line">
                {saved.length === 0 ? (
                  <p className="p-3 text-[13px] text-mute">
                    No saved meals yet. <Link href="/me#meals" className="font-semibold text-ink underline">Add some on your profile</Link>.
                  </p>
                ) : (
                  <ul className="divide-y divide-line">
                    {saved.map((s) => (
                      <li key={s.id}>
                        <button
                          disabled={pending}
                          onClick={() => run(async () => { const r = await logSavedMeal(view.day, s.id, slot); setPicker(null); return r; })}
                          className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left active:bg-raised"
                        >
                          <span className="truncate text-[14px]">{s.name}</span>
                          <span className="tabular shrink-0 text-[12px] text-mute">{s.kcal} kcal · P {s.protein_g}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        );
      })}
      <p className="text-center text-[12px] text-mute">Saved meals count toward your macros without posting to the feed.</p>
    </div>
  );
}
