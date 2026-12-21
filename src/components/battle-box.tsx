import Link from "next/link";
import { ChevronRight, Swords } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { BATTLE_LABEL, type Tally } from "@/lib/battle";

type Person = { id: string; name: string; avatar: string | null };

/** Square box on Me: you vs one person, last 7 days, each scored against their own targets. */
export function BattleBox({ me, rival, rows, score, canPick }: { me: Person; rival: Person | null; rows: Tally[]; score: { me: number; them: number }; canPick: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <Link href="/battle" className="card flex h-[236px] flex-col overflow-hidden p-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 text-[13px] font-bold"><Swords size={13} /> Battle</span>
          {rival && <span className="text-[10px] text-mute">Last 7 days</span>}
        </div>
        {!rival ? (
          <div className="m-auto space-y-1.5 px-1 text-center">
            <p className="text-[13px] font-semibold">{canPick ? "Pick someone to battle" : "No one to battle yet"}</p>
            <p className="text-[11px] leading-snug text-mute">{canPick ? "You vs a friend on macros, water, activity and sleep." : "Battles work with people who share their Scores with you."}</p>
          </div>
        ) : (
          <>
            <div className="mt-2 flex items-center justify-between">
              <Avatar name={me.name} url={me.avatar} seed={me.id} size={30} />
              <span className="font-display tabular text-[24px] leading-none font-bold">
                <span className={score.me >= score.them ? "text-ink" : "text-mute"}>{score.me}</span>
                <span className="px-1 text-mute">–</span>
                <span className={score.them >= score.me ? "text-ink" : "text-mute"}>{score.them}</span>
              </span>
              <Avatar name={rival.name} url={rival.avatar} seed={rival.id} size={30} />
            </div>
            <div className="mt-0.5 flex justify-between text-[10px] text-mute">
              <span>You</span>
              <span className="max-w-[60%] truncate">{rival.name.split(" ")[0]}</span>
            </div>
            <ul className="mt-1.5 flex flex-1 flex-col justify-around">
              {rows.map((r) => (
                <li key={r.key} className="grid grid-cols-[1fr_auto_1fr] items-center text-[13px]">
                  <span className={`tabular ${r.winner === "me" ? "font-bold" : "text-mute"}`}>
                    {r.winner === "me" && <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-accent align-middle" />}
                    {r.me ?? "–"}
                  </span>
                  <span className="text-[10px] font-semibold tracking-wide text-mute uppercase">{BATTLE_LABEL[r.key]}</span>
                  <span className={`tabular text-right ${r.winner === "them" ? "font-bold" : "text-mute"}`}>
                    {r.them ?? "–"}
                    {r.winner === "them" && <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-run align-middle" />}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Link>
      <Link href="/battle" className="flex h-10 items-center justify-center gap-1 rounded-xl bg-raised text-[13px] font-semibold">
        {rival ? "Battle stats" : canPick ? "Choose" : "How it works"} <ChevronRight size={15} />
      </Link>
    </div>
  );
}
