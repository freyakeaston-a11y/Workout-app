"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Link2, RefreshCw } from "lucide-react";
import { saveHealthManual } from "@/app/actions/plan";
import { timeAgo } from "@/lib/format";


export function HealthPanel({ connected, lastSynced, lastError, todayKey, flash, notes = [] }: { connected: boolean; lastSynced: string | null; lastError: string | null; todayKey: string; flash: string | null; notes?: string[] }) {
  const router = useRouter();
  const [syncing, startSync] = useTransition();
  const [saving, startSave] = useTransition();
  const [msg, setMsg] = useState<string | null>(flash);
  const [manual, setManual] = useState(false);
  const [f, setF] = useState({ day: todayKey, hours: "", minutes: "", score: "", bedtime: "", steps: "" });

  return (
    <section id="health" className="space-y-3">
      <h2 className="font-display text-[18px] font-bold">Connection</h2>

      <div className="card space-y-3 p-4">
        {connected ? (
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent"><Link2 size={18} /></span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">athletedata connected</div>
              <div className="text-[13px] text-mute">{lastSynced ? `Synced ${timeAgo(lastSynced)} ago · syncs every morning` : "Not synced yet"}</div>
            </div>
            <button
              aria-label="Sync now"
              disabled={syncing}
              onClick={() =>
                startSync(async () => {
                  const r = await fetch("/api/athletedata/sync", { method: "POST" }).then((x) => x.json()).catch(() => ({ error: "Network error" }));
                  setMsg(r.error ? r.error : `Synced ${r.days} day${r.days === 1 ? "" : "s"}.`);
                  router.refresh();
                })
              }
              className="flex h-10 w-10 items-center justify-center rounded-full bg-raised"
            >
              <RefreshCw size={18} className={syncing ? "animate-spin" : ""} />
            </button>
          </div>
        ) : (
          <>
            <p className="text-[15px]">Connect athletedata to pull sleep and steps from your Apple Watch or Oura ring automatically.</p>
            <a href="/api/athletedata/connect" className="btn btn-primary w-full">Connect athletedata</a>
            <p className="text-[12px] text-mute">You need an athletedata account with your watch or ring linked to it first. See the setup guide.</p>
          </>
        )}
        {connected && lastError && !msg && <p className="rounded-lg bg-danger/12 px-3 py-2 text-[13px] text-danger">Last sync failed: {lastError}</p>}
        {msg && <p className="rounded-xl bg-raised px-3 py-2 text-[14px]">{msg}</p>}
        {connected && notes.length > 0 && (
          <details className="text-[12px] text-mute">
            <summary className="cursor-pointer">What the last sync got</summary>
            <ul className="mt-1 space-y-1 break-words">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </details>
        )}
        {connected && (
          <button
            className="text-[13px] text-mute underline"
            onClick={async () => {
              await fetch("/api/athletedata/disconnect", { method: "POST" });
              router.refresh();
            }}
          >
            Disconnect
          </button>
        )}
      </div>

      {manual ? (
        <form
          className="card space-y-3 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const mins = (Number(f.hours) || 0) * 60 + (Number(f.minutes) || 0);
            startSave(async () => {
              await saveHealthManual(f.day, {
                sleep_minutes: mins || null,
                sleep_score: f.score ? Number(f.score) : null,
                bedtime: f.bedtime ? new Date(`${f.day}T${f.bedtime}`).toISOString() : null,
                steps: f.steps ? Number(f.steps) : null,
              });
              setManual(false);
              router.refresh();
            });
          }}
        >
          <label className="block text-[12px] text-mute">Day<input type="date" className="field mt-1" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} /></label>
          <div className="grid grid-cols-3 gap-2">
            <label className="text-[12px] text-mute">Sleep h<input className="field mt-1" inputMode="numeric" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} /></label>
            <label className="text-[12px] text-mute">min<input className="field mt-1" inputMode="numeric" value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} /></label>
            <label className="text-[12px] text-mute">Score<input className="field mt-1" inputMode="numeric" value={f.score} onChange={(e) => setF({ ...f, score: e.target.value })} /></label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[12px] text-mute">Fell asleep<input type="time" className="field mt-1" value={f.bedtime} onChange={(e) => setF({ ...f, bedtime: e.target.value })} /></label>
            <label className="text-[12px] text-mute">Steps<input className="field mt-1" inputMode="numeric" value={f.steps} onChange={(e) => setF({ ...f, steps: e.target.value })} /></label>
          </div>
          <button className="btn btn-ghost w-full" disabled={saving}>Save</button>
        </form>
      ) : (
        <button className="text-[14px] font-semibold text-mute" onClick={() => setManual(true)}>+ Add sleep or steps yourself</button>
      )}
    </section>
  );
}
