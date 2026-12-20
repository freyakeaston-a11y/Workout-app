"use client";
import { useState, useTransition } from "react";
import { AlertTriangle, X } from "lucide-react";
import { setWarningOff } from "@/app/actions/planner";

export function WarningCard({ kind, text }: { kind: string; text: string }) {
  const [gone, setGone] = useState(false);
  const [ask, setAsk] = useState(false);
  const [, start] = useTransition();
  if (gone) return null;
  return (
    <div className="flex items-start gap-3 rounded-xl border border-meal/40 bg-meal/10 px-3.5 py-3">
      <AlertTriangle size={17} className="mt-0.5 shrink-0 text-meal" />
      <div className="min-w-0 flex-1 text-[13px]">
        {text}
        {ask && (
          <div className="mt-2 flex gap-2">
            <button className="chip min-h-8 px-2.5 text-[12px]" onClick={() => setGone(true)}>Hide for now</button>
            <button className="chip min-h-8 px-2.5 text-[12px]" onClick={() => { setGone(true); start(() => setWarningOff(kind, true)); }}>Never show this kind</button>
          </div>
        )}
      </div>
      <button aria-label="Dismiss" onClick={() => setAsk(true)} className="text-mute"><X size={16} /></button>
    </div>
  );
}
