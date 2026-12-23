"use client";
import { useState, useTransition } from "react";
import { RestTimer, setFinished } from "@/components/rest-timer";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, HeartPulse, Plus, RefreshCw, Target, TrendingUp, Watch } from "lucide-react";
import { saveWorkout } from "@/app/actions/log";
import { ensureExercise } from "@/app/actions/plan";
import { PrivacyToggle } from "@/components/form-bits";
import { Confetti } from "@/components/confetti";
import { kg } from "@/lib/format";
import { suggestNext, type LastTime, type Suggestion } from "@/lib/suggest";
import { conversionOf, convertWeight, defaultEquipment, dumbbellName, equipmentLabel, stepFor, type Equipment } from "@/lib/equipment";
import type { Feel } from "@/lib/types";

const FEELS: { value: Feel; label: string; glyph: string; hint: string }[] = [
  { value: "easy", label: "Easy", glyph: "▲", hint: "Had plenty left" },
  { value: "doable", label: "Doable", glyph: "●", hint: "About right" },
  { value: "hard", label: "Hard", glyph: "▼", hint: "Struggled" },
];

type SetInput = { reps: string; weight: string; done: boolean };
export type SessionExercise = {
  exercise_id: string;
  name: string;
  target: string | null;
  ref: string | null;
  goal: { weight: number | null; reps: number | null } | null;
  last: LastTime | null;
  /** What last time's sets were done with (null: no toggle for this exercise). */
  lastEquipment?: Equipment | null;
  /** Barbell or dumbbell today; null when the exercise has only one version. */
  equipment?: Equipment | null;
  suggestion: Suggestion | null;
  feel?: Feel | null;
  sets: SetInput[];
};

export type DeviceWorkout = { started_at: string; ended_at: string | null; activity: string | null; kcal: number | null; avg_hr: number | null; source: string | null };
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const minutesOf = (d: DeviceWorkout) => (d.ended_at ? Math.round((new Date(d.ended_at).getTime() - new Date(d.started_at).getTime()) / 60000) : null);

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const setsSummary = (sets: { reps: number; weight: number }[]) => sets.map((s) => `${s.weight > 0 ? `${s.weight}kg` : "–"} × ${s.reps}`).join(" · ");

export function WorkoutSession({
  title,
  templateId,
  initial,
  days,
  device = [],
  connected = false,
  defaultPrivate = false,
}: {
  title: string;
  templateId: string | null;
  initial: SessionExercise[];
  days: { id: string; name: string; eyebrow: string | null }[];
  device?: DeviceWorkout[];
  connected?: boolean;
  defaultPrivate?: boolean;
}) {
  const router = useRouter();
  const [exercises, setExercises] = useState(initial);
  const [name, setName] = useState(title);
  const [notes, setNotes] = useState("");
  const [isPrivate, setPrivate] = useState(defaultPrivate);
  const [newEx, setNewEx] = useState("");
  // Time comes from the workout you tracked on your ring or watch, not a timer here.
  const [deviceAt, setDeviceAt] = useState<string | null>(device[0]?.started_at ?? null);
  const [syncing, startSync] = useTransition();
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ id: string; levelUps: string[]; weightUp?: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const patchEx = (ei: number, fn: (x: SessionExercise) => SessionExercise) => setExercises((xs) => xs.map((x, i) => (i === ei ? fn(x) : x)));
  // Switch barbell <-> dumbbell: typed weights and the suggestion convert to the other.
  const switchTo = (ei: number, to: Equipment) =>
    patchEx(ei, (x) => {
      if (!x.equipment || x.equipment === to) return x;
      const from = x.equipment;
      const conv = (w: string) => (w.trim() && Number(w.replace(",", ".")) > 0 ? String(convertWeight(x.name, Number(w.replace(",", ".")), from, to)) : w);
      const lastAsNow = x.last && x.lastEquipment ? { ...x.last, sets: x.last.sets.map((st) => ({ ...st, weight: convertWeight(x.name, st.weight, x.lastEquipment!, to) })) } : x.last;
      const suggestion = lastAsNow ? suggestNext(lastAsNow, stepFor(to)) : x.suggestion;
      // Sets that held the old suggestion take the new one; anything typed by hand is converted.
      const fromSugg = x.suggestion?.weight != null ? String(x.suggestion.weight) : null;
      return { ...x, equipment: to, suggestion, sets: x.sets.map((st) => ({ ...st, weight: fromSugg && st.weight === fromSugg && suggestion?.weight != null ? String(suggestion.weight) : conv(st.weight) })) };
    });
  const update = (ei: number, si: number, patch: Partial<SetInput>) => patchEx(ei, (x) => ({ ...x, sets: x.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) }));

  if (result) {
    return (
      <div className="relative space-y-4 px-4 pt-6 text-center">
        {result.weightUp && <Confetti id={`done-${result.id}`} always />}
        <div className="mx-auto flex h-20 w-20 items-center justify-center bg-accent text-accent-ink">
          <Check size={40} strokeWidth={3} />
        </div>
        <h2 className="font-display text-[28px] font-bold">Session saved</h2>
        {result.levelUps.length > 0 ? (
          <ul className="space-y-2 text-left">
            {result.levelUps.map((l) => (
              <li key={l} className="flex items-center gap-2 rounded-lg bg-accent/12 px-4 py-3 font-medium text-accent">
                <TrendingUp size={18} /> {l}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-mute">Logged and shared{isPrivate ? " (only you can see it)" : " with your friends"}.</p>
        )}
        <button className="btn btn-primary w-full" onClick={() => router.push(`/activity/${result.id}`)}>See post</button>
        <Link href="/progress" className="btn btn-ghost w-full">See progress</Link>
      </div>
    );
  }

  const save = () =>
    start(async () => {
      setError(null);
      // Numbers are prefilled, so only sets ticked Done count (blanks fall back to last time's numbers).
      const payload = exercises
        .map((e) => ({
          exercise_id: e.exercise_id,
          name: e.name,
          feel: e.feel ?? null,
          equipment: e.equipment ?? null,
          sets: e.sets
            .map((s, i) => {
              if (!s.done) return { reps: 0, weight_kg: 0 };
              const prevRaw = e.last?.sets[Math.min(i, (e.last?.sets.length ?? 1) - 1)];
              const prev = prevRaw && e.equipment && e.lastEquipment ? { ...prevRaw, weight: convertWeight(e.name, prevRaw.weight, e.lastEquipment, e.equipment) } : prevRaw;
              const weight = s.weight.trim() || (s.done && prev ? String(prev.weight) : "");
              const reps = s.reps.trim() || (s.done && prev ? String(prev.reps) : "");
              return { reps: Number(reps) || 0, weight_kg: Number(weight.replace(",", ".")) || 0 };
            })
            .filter((s) => s.reps > 0),
        }))
        .filter((e) => e.sets.length);
      if (!payload.length) return setError("Tap Done on the sets you finished, then save.");
      try {
        const d = device.find((x) => x.started_at === deviceAt) ?? null;
        const r = await saveWorkout({
          title: name || title,
          notes,
          is_private: isPrivate,
          template_id: templateId,
          duration_min: d ? minutesOf(d) : null,
          device: d ? { started_at: d.started_at, kcal: d.kcal, avg_hr: d.avg_hr, source: d.source } : null,
          exercises: payload,
        });
        if ("error" in r) return setError(r.error);
        setResult(r);
      } catch (err) {
        setError((err as Error).message);
      }
    });

  return (
    <div className="space-y-3 px-4 pb-24">
      <RestTimer />
      {days.length > 1 && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {days.map((d) => (
            <button
              key={d.id}
              onClick={() => d.id !== templateId && router.replace(`/log/workout?template=${d.id}`)}
              aria-pressed={d.id === templateId}
              className={`shrink-0 rounded-lg border px-3 py-2 text-left text-[13px] font-semibold ${d.id === templateId ? "border-accent bg-accent text-accent-ink" : "border-line bg-card text-mute"}`}
            >
              {d.eyebrow && <span className="block text-[11px] font-normal opacity-80">{d.eyebrow}</span>}
              {d.name}
            </button>
          ))}
        </div>
      )}

      <div className="rounded-lg border border-line px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold"><Watch size={14} className="text-mute" /> From your ring or watch</span>
          {connected && (
            <button
              type="button"
              disabled={syncing}
              onClick={() =>
                startSync(async () => {
                  setSyncMsg(null);
                  const r = await fetch("/api/athletedata/sync", { method: "POST" }).then((x) => x.json()).catch(() => ({ error: "Network error" }));
                  if (r.error) setSyncMsg(r.error);
                  router.refresh();
                })
              }
              className="flex items-center gap-1 text-[12px] font-semibold text-mute"
            >
              <RefreshCw size={13} className={syncing ? "animate-spin" : ""} /> {syncing ? "Syncing…" : "Sync"}
            </button>
          )}
        </div>
        {device.length > 0 ? (
          <div className="mt-2 space-y-1.5">
            {device.map((d) => {
              const on = d.started_at === deviceAt;
              const mins = minutesOf(d);
              return (
                <button
                  key={d.started_at}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDeviceAt(on ? null : d.started_at)}
                  className={`flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left text-[13px] ${on ? "border-accent bg-accent/12" : "border-line"}`}
                >
                  <span>
                    <span className="font-semibold capitalize">{(d.activity ?? "Workout").replace(/_/g, " ")}</span>
                    <span className="text-mute"> · {clock(d.started_at)}{d.ended_at ? `–${clock(d.ended_at)}` : ""}</span>
                  </span>
                  <span className="tabular flex items-center gap-2 text-mute">
                    {mins != null && <span className="font-semibold text-ink">{mins} min</span>}
                    {d.kcal != null && <span>{d.kcal} kcal</span>}
                    {d.avg_hr != null && <span className="flex items-center gap-0.5"><HeartPulse size={12} />{d.avg_hr}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="mt-1 text-[12px] text-mute">
            {connected ? "No workout from today yet. Start one on your Oura app or watch; tap Sync once it's saved there." : <>Connect athletedata on <Link href="/health" className="underline">Sleep and steps</Link> to take the time from Oura.</>}
          </p>
        )}
        {syncMsg && <p className="mt-1 text-[12px] text-danger">{syncMsg}</p>}
      </div>

      {exercises.map((ex, ei) => {
        const done = ex.sets.filter((s) => s.done).length;
        return (
          <section key={ex.exercise_id + ei} className="card p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-[16px] leading-tight font-semibold">{ex.name}</h3>
                <div className="mt-0.5 text-[12px] text-mute">
                  {[ex.target && `Target ${ex.target}`, ex.ref && `Start ref ${ex.ref}`].filter(Boolean).join(" · ")}
                </div>
              </div>
              <div className="tabular shrink-0 text-[12px] text-mute">{done}/{ex.sets.length} sets</div>
            </div>
            {ex.equipment && (
              <div className="mt-2 flex items-center gap-2">
                <div className="flex border border-line p-0.5 text-[12px] font-semibold" role="group" aria-label="Barbell or dumbbell">
                  {(["barbell", "dumbbell"] as const).map((eq) => (
                    <button key={eq} type="button" aria-pressed={ex.equipment === eq} onClick={() => switchTo(ei, eq)} className={`px-3 py-1 capitalize ${ex.equipment === eq ? "bg-ink text-bg" : "text-mute"}`}>
                      {eq === "dumbbell" ? dumbbellName(ex.name) : "Barbell"}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-mute">{ex.equipment === "dumbbell" ? `kg = ${equipmentLabel(ex.name, "dumbbell")}` : "kg = whole bar"}</span>
              </div>
            )}
            {ex.goal && (
              <div className="mt-1.5 flex items-center gap-1 text-[12px] font-semibold text-accent">
                <Target size={12} /> Goal {ex.goal.weight != null ? kg(ex.goal.weight) : ""}
                {ex.goal.reps != null ? ` × ${ex.goal.reps}` : ""}
              </div>
            )}

            {ex.last && (
              <div className="mt-2.5 rounded-lg border border-line bg-raised/50 px-2.5 py-2 text-[12.5px] leading-relaxed text-mute">
                <b className="font-semibold text-ink">Last time ({shortDate(ex.last.when)}):</b> {setsSummary(ex.last.sets)}
                {ex.lastEquipment && ex.equipment && ex.lastEquipment !== ex.equipment ? ` (${ex.lastEquipment === "dumbbell" ? "dumbbells" : "barbell"})` : ""}
                {ex.last.feel && (
                  <>
                    {" "}· felt <b className="font-semibold text-ink">{ex.last.feel}</b>
                  </>
                )}
                {ex.lastEquipment && ex.equipment && ex.lastEquipment !== ex.equipment && (
                  <>
                    <br />
                    <span className="text-ink">
                      With {ex.equipment === "dumbbell" ? (dumbbellName(ex.name) === "Goblet" ? "a goblet squat" : "dumbbells") : "a barbell"} that&apos;s about{" "}
                      <b>{setsSummary(ex.last.sets.map((st) => ({ ...st, weight: convertWeight(ex.name, st.weight, ex.lastEquipment!, ex.equipment!) })))}</b>
                      {ex.equipment === "dumbbell" ? ` (${equipmentLabel(ex.name, "dumbbell")})` : ""}.
                    </span>
                  </>
                )}
                {ex.suggestion && (
                  <>
                    <br />
                    {ex.suggestion.text}
                    {ex.suggestion.weight != null && (
                      <>
                        <br />
                        <button
                          type="button"
                          onClick={() => patchEx(ei, (x) => ({ ...x, sets: x.sets.map((s) => ({ ...s, weight: String(ex.suggestion!.weight) })) }))}
                          className="mt-1.5 rounded-md border border-accent px-2.5 py-1 text-[12px] font-semibold text-ink"
                        >
                          Use {ex.suggestion.weight}kg for all sets
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="mt-3 grid grid-cols-3 gap-2">
              {ex.sets.map((s, si) => {
                const prev = ex.last?.sets[si];
                return (
                  <div key={si}>
                    <div className="mb-1 text-[11px] tracking-[0.06em] text-mute uppercase">Set {si + 1}</div>
                    <input className="field tabular mb-1.5 px-2 py-2 text-[14px]" inputMode="decimal" value={s.weight} placeholder={ex.equipment === "dumbbell" ? "kg each" : prev && prev.weight > 0 && (!ex.lastEquipment || ex.lastEquipment === ex.equipment) ? `${prev.weight} kg` : "kg"} onChange={(e) => update(ei, si, { weight: e.target.value })} aria-label={`${ex.name} set ${si + 1} weight in kg`} />
                    <input className="field tabular mb-1.5 px-2 py-2 text-[14px]" inputMode="numeric" value={s.reps} placeholder={prev ? `${prev.reps} reps` : "reps"} onChange={(e) => update(ei, si, { reps: e.target.value })} aria-label={`${ex.name} set ${si + 1} reps`} />
                    <button
                      type="button"
                      aria-pressed={s.done}
                      onClick={() => { if (!s.done) setFinished(); update(ei, si, { done: !s.done }); }}
                      className={`w-full rounded-md border py-1.5 text-[12px] font-semibold ${s.done ? "border-ink bg-ink text-bg" : "border-line text-mute"}`}
                    >
                      {s.done ? "✓ Done" : "Mark done"}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex justify-end gap-3 text-[12px] font-semibold text-mute">
              {ex.sets.length > 1 && <button type="button" onClick={() => patchEx(ei, (x) => ({ ...x, sets: x.sets.slice(0, -1) }))}>Remove set</button>}
              <button type="button" onClick={() => patchEx(ei, (x) => ({ ...x, sets: [...x.sets, { reps: "", weight: "", done: false }] }))}>+ Add set</button>
            </div>

            <div className="mt-2.5 border-t border-line pt-3">
              <div className="mb-1.5 text-[12px] text-mute">How did this weight feel?</div>
              <div className="grid grid-cols-3 gap-2">
                {FEELS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    aria-pressed={ex.feel === f.value}
                    onClick={() => patchEx(ei, (x) => ({ ...x, feel: x.feel === f.value ? null : f.value }))}
                    className={`rounded-lg border px-1 py-2 text-[13px] font-semibold ${ex.feel === f.value ? "border-accent bg-accent text-accent-ink" : "border-line text-ink"}`}
                  >
                    {f.glyph} {f.label}
                    <span className={`block text-[10.5px] font-normal ${ex.feel === f.value ? "opacity-85" : "text-mute"}`}>{f.hint}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        );
      })}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = newEx.trim();
          if (!n) return;
          setNewEx("");
          start(async () => {
            const id = await ensureExercise(n);
            setExercises((xs) => [...xs, { exercise_id: id, name: n, target: null, ref: null, goal: null, last: null, equipment: conversionOf(n) ? defaultEquipment(n) : null, suggestion: null, sets: [0, 1, 2].map(() => ({ reps: "", weight: "", done: false })) }]);
          });
        }}
      >
        <input className="field flex-1" placeholder="Add an exercise" value={newEx} onChange={(e) => setNewEx(e.target.value)} />
        <button className="btn btn-ghost" disabled={!newEx.trim() || pending}>
          <Plus size={16} />
        </button>
      </form>

      <div className="card space-y-3 p-4">
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Title" />
        <textarea className="field min-h-16" placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <PrivacyToggle value={isPrivate} onChange={setPrivate} />
      </div>

      {error && <p className="rounded-lg bg-danger/15 px-4 py-3 text-[14px] text-danger">{error}</p>}
      <button className="btn btn-primary w-full text-[16px]" disabled={pending} onClick={save}>
        {pending ? "Saving…" : "Save session"}
      </button>
      <p className="text-center text-[12px] text-mute">Sets are filled in from the suggestion. Change any number, or just tap Done. Easy raises your next suggestion by about 5%.</p>
    </div>
  );
}
