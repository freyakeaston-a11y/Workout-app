"use client";
import { useTransition } from "react";
import { setFeature } from "@/app/actions/planner";

export function FeatureOff({ feature, text }: { feature: string; text: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="mb-4 flex items-center gap-3 rounded-xl border border-line bg-card px-3.5 py-3">
      <p className="flex-1 text-[13px] text-mute">{text}</p>
      <button disabled={pending} onClick={() => start(() => setFeature(feature, true).then(() => undefined))} className="btn btn-primary min-h-9 px-3 text-[13px]">{pending ? "…" : "Turn on"}</button>
    </div>
  );
}
