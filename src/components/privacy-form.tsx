"use client";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { savePrivacy } from "@/app/actions/social";
import { AUTO_POST, SHARE_KEYS, autoPosts } from "@/lib/privacy";

function Tick({ on }: { on: boolean }) {
  return <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${on ? "border-accent bg-accent text-accent-ink" : "border-line"}`}>{on && <Check size={15} strokeWidth={3} />}</span>;
}

export function PrivacyForm({ publicShare, autoPost }: { publicShare: string[]; autoPost: Record<string, boolean> }) {
  const [share, setShare] = useState(publicShare);
  const [auto, setAuto] = useState<Record<string, boolean>>(Object.fromEntries(AUTO_POST.map((a) => [a.key, autoPosts(autoPost, a.key)])));
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div className="card p-4">
        <h3 className="text-[15px] font-bold">What followers see</h3>
        <p className="mt-0.5 text-[12px] text-mute">Anyone who follows you sees this, unless you choose something different on their profile (Friends, tap them).</p>
        <ul className="mt-2 divide-y divide-line">
          {SHARE_KEYS.map((k) => {
            const on = share.includes(k.key);
            return (
              <li key={k.key}>
                <button className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => setShare(on ? share.filter((x) => x !== k.key) : [...share, k.key])}>
                  <Tick on={on} />
                  <span className="flex-1">
                    <span className="block text-[15px] font-semibold">{k.label}</span>
                    <span className="block text-[12px] text-mute">{k.hint}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="card p-4">
        <h3 className="text-[15px] font-bold">Post to the feed automatically</h3>
        <p className="mt-0.5 text-[12px] text-mute">Turned off, new entries start as &quot;Only me&quot;. You can still change each one when you log it.</p>
        <ul className="mt-2 divide-y divide-line">
          {AUTO_POST.map((a) => (
            <li key={a.key}>
              <button className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => setAuto({ ...auto, [a.key]: !auto[a.key] })}>
                <Tick on={!!auto[a.key]} />
                <span className="flex-1 text-[15px] font-semibold">{a.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary min-h-11 flex-1" disabled={pending} onClick={() => start(async () => { const r = await savePrivacy({ public_share: share, auto_post: auto }); setMsg("error" in r ? r.error! : "Saved"); })}>
          {pending ? "Saving…" : "Save privacy"}
        </button>
        {msg && <span className="text-[13px] text-mute">{msg}</span>}
      </div>
    </div>
  );
}
