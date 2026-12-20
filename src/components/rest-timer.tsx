"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Timer, X } from "lucide-react";

const TARGETS = [60, 90, 120, 180];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Tell the rest timer a set was just finished (it only starts by itself if you turned that on). */
export const setFinished = () => window.dispatchEvent(new Event("pulse:set-done"));

function beep() {
  try {
    const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
    navigator.vibrate?.([200, 100, 200]);
  } catch {}
}

/**
 * Rest timer for breaks between sets. You start it; it counts up from the moment you tap, so it stays right
 * even if the screen locks, and beeps when your chosen rest is up.
 */
export function RestTimer() {
  const [open, setOpen] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const [target, setTarget] = useState(90);
  const [auto, setAuto] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const beeped = useRef(false);

  useEffect(() => {
    const t = Number(localStorage.getItem("rest-target"));
    if (TARGETS.includes(t)) setTarget(t);
    setAuto(localStorage.getItem("rest-auto") === "1");
  }, []);

  const start = () => { setStartedAt(Date.now()); setPausedAt(null); beeped.current = false; setNow(Date.now()); };

  useEffect(() => {
    const onDone = () => { if (localStorage.getItem("rest-auto") === "1") { setOpen(true); start(); } };
    window.addEventListener("pulse:set-done", onDone);
    return () => window.removeEventListener("pulse:set-done", onDone);
  }, []);

  useEffect(() => {
    if (startedAt == null || pausedAt != null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [startedAt, pausedAt]);

  const elapsed = startedAt == null ? 0 : Math.max(0, Math.floor(((pausedAt ?? now) - startedAt) / 1000));
  const up = startedAt != null && elapsed >= target;
  useEffect(() => {
    if (up && !beeped.current) { beeped.current = true; beep(); }
  }, [up]);

  const bottom = "calc(env(safe-area-inset-bottom) + 76px)";
  if (!open)
    return (
      <button onClick={() => setOpen(true)} style={{ bottom }} className="fixed right-4 z-40 flex h-12 items-center gap-2 rounded-full border border-line bg-card px-4 text-[14px] font-semibold shadow-xl">
        <Timer size={17} className="text-accent" /> {startedAt != null ? <span className="tabular">{fmt(elapsed)}</span> : "Rest"}
      </button>
    );

  const pct = Math.min(100, (elapsed / target) * 100);
  return (
    <div style={{ bottom }} className="fixed inset-x-4 z-40 rounded-2xl border border-line bg-card p-3.5 shadow-2xl">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold tracking-wide text-mute uppercase">{up ? "Rest's up, next set" : startedAt != null ? "Resting" : "Rest timer"}</div>
          <div className={`font-display tabular text-[34px] leading-tight font-bold ${up ? "text-accent" : ""}`}>{fmt(elapsed)}<span className="text-[15px] font-semibold text-mute"> / {fmt(target)}</span></div>
        </div>
        {startedAt == null ? (
          <button aria-label="Start rest" onClick={start} className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-ink"><Play size={20} /></button>
        ) : (
          <>
            <button aria-label="Restart" onClick={start} className="flex h-11 w-11 items-center justify-center rounded-full bg-raised"><RotateCcw size={18} /></button>
            <button
              aria-label={pausedAt ? "Resume" : "Pause"}
              onClick={() => { if (pausedAt) { setStartedAt((s) => (s ?? 0) + (Date.now() - pausedAt)); setPausedAt(null); } else setPausedAt(Date.now()); }}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-raised"
            >
              {pausedAt ? <Play size={18} /> : <Pause size={18} />}
            </button>
          </>
        )}
        <button aria-label="Close timer" onClick={() => { setOpen(false); if (up) setStartedAt(null); }} className="flex h-9 w-9 items-center justify-center rounded-full text-mute"><X size={18} /></button>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised"><div className={`h-full rounded-full ${up ? "bg-accent" : "bg-accent/60"}`} style={{ width: `${pct}%` }} /></div>
      <div className="mt-3 flex items-center gap-1.5">
        {TARGETS.map((t) => (
          <button key={t} onClick={() => { setTarget(t); localStorage.setItem("rest-target", String(t)); beeped.current = elapsed >= t; }} className={`chip min-h-8 flex-1 justify-center px-2 text-[12px] ${t === target ? "chip-on" : ""}`}>{fmt(t)}</button>
        ))}
      </div>
      <label className="mt-2.5 flex items-center gap-2 text-[12px] text-mute">
        <input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); localStorage.setItem("rest-auto", e.target.checked ? "1" : "0"); }} className="h-4 w-4 accent-[var(--color-accent)]" />
        Start by itself when I mark a set done
      </label>
    </div>
  );
}
