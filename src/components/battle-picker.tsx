"use client";
import { useOptimistic, useTransition } from "react";
import { Avatar } from "@/components/avatar";
import { setBattleWith } from "@/app/actions/goal";

/** Pick who you battle. Only people who share their Scores with you are listed. */
export function BattlePicker({ rivals, current }: { rivals: { id: string; name: string; avatar: string | null }[]; current: string | null }) {
  const [, start] = useTransition();
  const [picked, setPicked] = useOptimistic(current);
  return (
    <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
      {rivals.map((r) => {
        const on = picked === r.id;
        return (
          <button
            key={r.id}
            aria-pressed={on}
            onClick={() => start(async () => { setPicked(r.id); await setBattleWith(r.id).catch(() => null); })}
            className={`flex w-[76px] shrink-0 flex-col items-center gap-1.5 border p-2 ${on ? "border-ink bg-card" : "border-transparent"}`}
          >
            <Avatar name={r.name} url={r.avatar} seed={r.id} size={44} />
            <span className={`w-full truncate text-center text-[12px] ${on ? "font-bold" : "text-mute"}`}>{r.name.split(" ")[0]}</span>
          </button>
        );
      })}
    </div>
  );
}
