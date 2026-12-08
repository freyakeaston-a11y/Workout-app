"use client";
import { useOptimistic, useTransition } from "react";
import { toggleReaction } from "@/app/actions/social";
import { REACTIONS } from "@/lib/types";

type R = { user_id: string; emoji: string };

export function Reactions({ activityId, me, reactions }: { activityId: string; me: string; reactions: R[] }) {
  const [, start] = useTransition();
  const [list, apply] = useOptimistic(reactions, (cur: R[], emoji: string) =>
    cur.some((r) => r.user_id === me && r.emoji === emoji) ? cur.filter((r) => !(r.user_id === me && r.emoji === emoji)) : [...cur, { user_id: me, emoji }],
  );
  return (
    <div className="no-scrollbar flex gap-1 overflow-x-auto">
      {REACTIONS.map((emoji) => {
        const count = list.filter((r) => r.emoji === emoji).length;
        const mine = list.some((r) => r.emoji === emoji && r.user_id === me);
        return (
          <button
            key={emoji}
            type="button"
            aria-pressed={mine}
            aria-label={`React ${emoji}`}
            onClick={() =>
              start(async () => {
                apply(emoji);
                await toggleReaction(activityId, emoji);
              })
            }
            className={`flex h-10 min-w-10 items-center justify-center gap-1 rounded-full px-2 text-[16px] transition active:scale-90 ${
              mine ? "bg-accent/15 ring-1 ring-accent/50" : count ? "bg-raised" : "opacity-60 grayscale-[40%]"
            }`}
          >
            <span>{emoji}</span>
            {count > 0 && <span className="tabular text-[12px] font-semibold text-ink/80">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}
