"use client";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { setFollowerShare } from "@/app/actions/social";
import { SHARE_KEYS, SHARE_PRESETS, presetOf } from "@/lib/privacy";

/** On a follower's profile: choose what they can see of yours. */
export function ShareControls({ followerId, name, share, publicShare }: { followerId: string; name: string; share: string[] | null; publicShare: string[] }) {
  const [custom, setCustom] = useState(share !== null);
  const [keys, setKeys] = useState<string[]>(share ?? publicShare);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);

  const save = (next: string[] | null) => {
    setSaved(false);
    start(async () => {
      const r = await setFollowerShare(followerId, next);
      if (r.ok) setSaved(true);
    });
  };
  const pick = (next: string[]) => { setCustom(true); setKeys(next); save(next); };
  const current = custom ? keys : publicShare;
  const level = presetOf(current);

  return (
    <section className="card p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-[17px] font-bold">What {name} can see</h2>
        <span className="text-[12px] text-mute">{pending ? "Saving…" : saved ? "Saved" : level ?? (custom ? "Custom" : "")}</span>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        <button onClick={() => { setCustom(false); setKeys(publicShare); save(null); }} className={`chip justify-center ${!custom ? "chip-on" : ""}`}>Public</button>
        {SHARE_PRESETS.map((p) => (
          <button key={p.name} onClick={() => pick(p.keys)} className={`chip justify-center ${custom && level === p.name ? "chip-on" : ""}`}>{p.name}</button>
        ))}
      </div>
      <p className="mt-2 text-[12px] text-mute">
        {!custom ? "Public means whatever you share with every follower (Settings, Privacy)." : SHARE_PRESETS.find((p) => p.name === level)?.hint ?? "Your own mix."}
      </p>
      <ul className="mt-3 divide-y divide-line">
        {SHARE_KEYS.map((k) => {
          const on = current.includes(k.key);
          return (
            <li key={k.key}>
              <button
                className="flex w-full items-center gap-3 py-2.5 text-left"
                onClick={() => pick(on ? current.filter((x) => x !== k.key) : [...current, k.key])}
              >
                <span className={`flex h-6 w-6 items-center justify-center rounded-md border ${on ? "border-accent bg-accent text-accent-ink" : "border-line"}`}>{on && <Check size={15} strokeWidth={3} />}</span>
                <span className="flex-1">
                  <span className="block text-[15px] font-semibold">{k.label}</span>
                  <span className="block text-[12px] text-mute">{k.hint}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[12px] text-mute">Posts you mark private stay hidden from everyone.</p>
    </section>
  );
}
