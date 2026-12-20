"use client";
import { useState, useTransition } from "react";
import { Check, Copy, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { markSlot, resetCalendarToken, saveCalendarLinks, saveCalendarSettings, syncCalendarNow } from "@/app/actions/calendar";
import { EVENT_KINDS, NUMBER_SETTINGS, TIME_SETTINGS, WORD_SETTINGS, type CalLink, type CalSettings } from "@/lib/calendar-core";

/** A "Time to self" slot with keep / dismiss. */
export function SlotRow({ start, label, time, urgent, kept, why, compact }: { start: string; label: string; time: string; urgent: boolean; kept: boolean; why: string; compact?: boolean }) {
  const [pending, go] = useTransition();
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    <div className={`flex items-center gap-2.5 rounded-lg px-3 py-2 ${urgent ? "bg-[#f59e0b]/12" : "bg-accent/10"}`}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${urgent ? "bg-[#f59e0b]" : "bg-accent"}`} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-semibold">
          {label} <span className={`font-normal ${urgent ? "text-[#f59e0b]" : "text-accent"}`}>· {urgent ? "urgent" : "suggested"}{kept ? " · kept" : ""}</span>
        </div>
        <div className="truncate text-[12px] text-mute">{time}{compact ? "" : ` · ${why}`}</div>
      </div>
      {!kept && (
        <button aria-label="Keep" disabled={pending} onClick={() => go(() => markSlot(start, "kept").then(() => undefined))} className="flex h-8 w-8 items-center justify-center rounded-full bg-raised text-accent">
          <Check size={15} />
        </button>
      )}
      <button
        aria-label={kept ? "Remove" : "Dismiss"}
        disabled={pending}
        onClick={() => go(async () => { setGone(true); await markSlot(start, "dismissed"); })}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-raised text-mute"
      >
        <X size={15} />
      </button>
    </div>
  );
}

export function SyncButton({ synced }: { synced: string | null }) {
  const [pending, go] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-2 text-[12px] text-mute">
      <span className="flex-1">{msg ?? (synced ? `Read ${synced}` : "Not read yet")}</span>
      <button disabled={pending} onClick={() => go(async () => { const r = await syncCalendarNow(); setMsg("error" in r && r.error ? r.error : "Up to date"); })} className="chip min-h-8 gap-1.5 px-3 text-[12px]">
        <RefreshCw size={13} className={pending ? "animate-spin" : ""} /> {pending ? "Reading…" : "Refresh"}
      </button>
    </div>
  );
}

export function LinksForm({ initial }: { initial: CalLink[] }) {
  const [links, setLinks] = useState<CalLink[]>(initial.length ? initial : [{ url: "", label: "Personal", kind: "auto" }]);
  const [pending, go] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (i: number, patch: Partial<CalLink>) => setLinks(links.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        go(async () => {
          const r = await saveCalendarLinks(links);
          setMsg("error" in r && r.error ? { ok: false, text: r.error } : { ok: true, text: "Saved and read." });
        });
      }}
    >
      {links.map((l, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-line p-3">
          <div className="flex gap-2">
            <input className="field flex-1" value={l.label} placeholder="Name, e.g. Personal" onChange={(e) => set(i, { label: e.target.value })} />
            <button type="button" aria-label="Remove calendar" className="p-2 text-mute" onClick={() => setLinks(links.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
          </div>
          <input className="field text-[13px]" value={l.url} inputMode="url" autoCapitalize="off" autoCorrect="off" placeholder="webcal://p…-caldav.icloud.com/published/2/…" onChange={(e) => set(i, { url: e.target.value })} />
          <label className="block text-[11px] text-mute">
            Events in this calendar are
            <select className="field mt-1" value={l.kind} onChange={(e) => set(i, { kind: e.target.value as CalLink["kind"] })}>
              <option value="auto">Sorted by their names (social, travel, work…)</option>
              {EVENT_KINDS.map((k) => <option key={k.key} value={k.key}>All {k.label.toLowerCase()}</option>)}
            </select>
          </label>
        </div>
      ))}
      <button type="button" className="chip min-h-9 gap-1.5 px-3 text-[13px]" onClick={() => setLinks([...links, { url: "", label: "", kind: "auto" }])}><Plus size={14} /> Another calendar</button>
      {msg && <p className={`text-[13px] ${msg.ok ? "text-accent" : "text-danger"}`}>{msg.text}</p>}
      <button className="btn btn-primary min-h-11 w-full" disabled={pending}>{pending ? "Reading your calendar…" : "Save"}</button>
    </form>
  );
}

export function SubscribeCard({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const [pending, go] = useTransition();
  const webcal = url.replace(/^https?:\/\//, "webcal://");
  return (
    <div className="space-y-3">
      <a href={webcal} className="btn btn-primary min-h-11 w-full">Add to Apple Calendar</a>
      <div className="flex items-center gap-2 rounded-lg bg-raised px-3 py-2">
        <span className="min-w-0 flex-1 truncate text-[12px] text-mute">{url}</span>
        <button type="button" aria-label="Copy link" className="text-accent" onClick={() => navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </button>
      </div>
      <p className="text-[12px] text-mute">
        Anyone with this link can see when your slots are (not your events). If it gets out,{" "}
        <button type="button" disabled={pending} className="font-semibold text-accent" onClick={() => go(() => resetCalendarToken().then(() => undefined))}>{pending ? "making a new one…" : "make a new link"}</button>
        {" "}and add it again.
      </p>
    </div>
  );
}

export function ThresholdsForm({ settings }: { settings: CalSettings }) {
  const [f, setF] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : String(v)])),
  );
  const [pending, go] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        go(async () => {
          const raw: Record<string, unknown> = { ...f };
          for (const w of WORD_SETTINGS) raw[w.key] = (f[w.key] ?? "").split(",");
          const r = await saveCalendarSettings(raw);
          setMsg("error" in r && r.error ? r.error : "Saved.");
        });
      }}
    >
      <div className="card divide-y divide-line">
        {NUMBER_SETTINGS.map((n) => (
          <label key={n.key} className="flex items-center gap-3 px-4 py-2.5">
            <span className="flex-1 text-[14px]">{n.label}{n.hint && <span className="block text-[11px] text-mute">{n.hint}</span>}</span>
            <input className="field tabular w-20 text-center" inputMode="numeric" value={f[n.key] ?? ""} onChange={(e) => setF({ ...f, [n.key]: e.target.value })} />
          </label>
        ))}
        {TIME_SETTINGS.map((t) => (
          <label key={t.key} className="flex items-center gap-3 px-4 py-2.5">
            <span className="flex-1 text-[14px]">{t.label}</span>
            <input type="time" className="field tabular w-36" value={f[t.key] ?? ""} onChange={(e) => setF({ ...f, [t.key]: e.target.value })} />
          </label>
        ))}
      </div>
      <div className="space-y-2.5">
        <p className="text-[12px] text-mute">Events are sorted by words in their names. Separate words with commas.</p>
        {WORD_SETTINGS.map((w) => (
          <label key={w.key} className="block text-[12px] font-semibold text-mute">
            {w.label}
            <textarea rows={2} className="field mt-1 text-[13px] font-normal" value={f[w.key] ?? ""} onChange={(e) => setF({ ...f, [w.key]: e.target.value })} />
          </label>
        ))}
      </div>
      {msg && <p className="text-[13px] text-accent">{msg}</p>}
      <button className="btn btn-primary min-h-11 w-full" disabled={pending}>{pending ? "Saving…" : "Save settings"}</button>
    </form>
  );
}
