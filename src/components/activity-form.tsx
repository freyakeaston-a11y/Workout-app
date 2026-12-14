"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HeartPulse, RefreshCw, Watch } from "lucide-react";
import { saveOtherActivity } from "@/app/actions/log";
import { PrivacyToggle, localNow } from "@/components/form-bits";
import { ACTIVITY_KINDS, INTENSITY, estimateKcal, kindOf, type Intensity } from "@/lib/activities";
import type { DeviceWorkout } from "@/components/workout-session";

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const minutesOf = (d: DeviceWorkout) => (d.ended_at ? Math.round((new Date(d.ended_at).getTime() - new Date(d.started_at).getTime()) / 60000) : null);

export function ActivityForm({ initialKind, device = [], connected = false, defaultPrivate = false }: { initialKind: string; device?: DeviceWorkout[]; connected?: boolean; defaultPrivate?: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState(kindOf(initialKind).key as string);
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState("");
  const [intensity, setIntensity] = useState<Intensity>("moderate");
  const [km, setKm] = useState("");
  const [notes, setNotes] = useState("");
  const [when, setWhen] = useState(localNow);
  const [isPrivate, setPrivate] = useState(defaultPrivate);
  const [deviceAt, setDeviceAt] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [syncing, startSync] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const picked = device.find((d) => d.started_at === deviceAt) ?? null;
  const k = kindOf(kind);
  const mins = Number(minutes) || (picked ? (minutesOf(picked) ?? 0) : 0);
  const kcal = picked?.kcal ?? (mins ? estimateKcal(kind, mins, intensity) : null);

  return (
    <form
      className="space-y-4 px-4 pb-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!mins) return setError("How long did it last?");
        start(async () => {
          const r = await saveOtherActivity({
            kind,
            title: title.trim() || k.label,
            notes,
            minutes: mins,
            intensity,
            distance_km: Number(km.replace(",", ".")) || null,
            is_private: isPrivate,
            performed_at: new Date(when).toISOString(),
            device: picked ? { started_at: picked.started_at, kcal: picked.kcal, avg_hr: picked.avg_hr, source: picked.source } : null,
          });
          if ("error" in r) return setError(r.error);
          router.push(`/activity/${r.id}`);
        });
      }}
    >
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {ACTIVITY_KINDS.map((x) => (
          <button type="button" key={x.key} onClick={() => setKind(x.key)} className={`chip shrink-0 ${kind === x.key ? "chip-on" : ""}`}>
            <span>{x.emoji}</span> {x.label}
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-line px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold"><Watch size={14} className="text-mute" /> From your ring or watch</span>
          {connected && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => startSync(async () => { await fetch("/api/athletedata/sync", { method: "POST" }).catch(() => null); router.refresh(); })}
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
              const m = minutesOf(d);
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
                    <span className="text-mute"> · {clock(d.started_at)}</span>
                  </span>
                  <span className="tabular flex items-center gap-2 text-mute">
                    {m != null && <span className="font-semibold text-ink">{m} min</span>}
                    {d.avg_hr != null && <span className="flex items-center gap-0.5"><HeartPulse size={12} />{d.avg_hr}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="mt-1 text-[12px] text-mute">{connected ? "Nothing from your device in the last day. Pick an effort below instead." : "No device linked. Pick an effort below and the app estimates heart rate and calories."}</p>
        )}
      </div>

      <div className="card space-y-3 p-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[12px] text-mute">
            Minutes
            <input className="field font-display tabular mt-1 text-[22px] font-bold" inputMode="numeric" placeholder={picked ? String(minutesOf(picked) ?? "") : "45"} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </label>
          <label className="text-[12px] text-mute">
            Distance (km, optional)
            <input className="field font-display tabular mt-1 text-[22px] font-bold" inputMode="decimal" placeholder="–" value={km} onChange={(e) => setKm(e.target.value)} />
          </label>
        </div>
        {!picked?.avg_hr && (
          <div>
            <div className="mb-1 text-[12px] text-mute">Effort</div>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(INTENSITY) as Intensity[]).map((i) => (
                <button type="button" key={i} onClick={() => setIntensity(i)} className={`rounded-lg border px-2 py-2.5 text-center ${intensity === i ? "border-accent bg-accent/12" : "border-line"}`}>
                  <span className="block text-[14px] font-bold">{INTENSITY[i].label}</span>
                  <span className="block text-[10px] leading-tight text-mute">{INTENSITY[i].hint}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <p className="tabular text-[13px] text-mute">
          {picked?.avg_hr ? `Heart rate ${picked.avg_hr} bpm from your device` : `About ${INTENSITY[intensity].hr} bpm (estimated)`}
          {kcal ? ` · ${kcal} kcal${picked?.kcal ? "" : " (est.)"}` : ""}
        </p>
      </div>

      <div className="card space-y-3 p-4">
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={k.label} />
        <textarea className="field min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" />
        {!picked && (
          <label className="block text-[12px] text-mute">
            When
            <input type="datetime-local" className="field mt-1" value={when} onChange={(e) => setWhen(e.target.value)} />
          </label>
        )}
      </div>
      <PrivacyToggle value={isPrivate} onChange={setPrivate} />
      {error && <p className="rounded-xl bg-danger/15 px-4 py-3 text-[14px] text-danger">{error}</p>}
      <button className="btn btn-primary w-full text-[17px]" disabled={pending}>
        {pending ? "Saving…" : `Save ${k.label.toLowerCase()}`}
      </button>
    </form>
  );
}
