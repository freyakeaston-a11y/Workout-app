import Link from "next/link";
import { Pause } from "lucide-react";
import { SCORE_COLOR, SCORE_KEYS, SCORE_LABEL, type DayScores } from "@/lib/scores";
import { issueOf } from "@/lib/issues";

function Ring({ value, color }: { value: number | null; color: string }) {
  const r = 19;
  const c = 2 * Math.PI * r;
  const v = value ?? 0;
  return (
    <svg viewBox="0 0 48 48" className="h-12 w-12 -rotate-90">
      <circle cx="24" cy="24" r={r} fill="none" stroke="var(--color-line)" strokeWidth="5" />
      {value != null && <circle cx="24" cy="24" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} />}
    </svg>
  );
}

export function ScoreRow({ label, s, editHref }: { label: string; s: DayScores; editHref?: string }) {
  return (
    <section className={`card p-3.5 ${label === "Yesterday" ? "opacity-90" : ""}`}>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[13px] font-bold tracking-wide text-mute uppercase">
          {label}
          {editHref && <Link href={editHref} className="ml-2 text-[12px] font-semibold tracking-normal text-accent normal-case">Edit</Link>}
        </h2>
        {s.issues.length > 0 && (
          <span className="truncate text-[12px] text-mute">{s.issues.map((i) => `${issueOf(i).emoji} ${issueOf(i).label}`).join(" · ")}</span>
        )}
      </div>
      {s.paused ? (
        <p className="flex items-center gap-2 py-3 text-[14px] text-mute"><Pause size={16} /> Scores paused for this day</p>
      ) : (
        <div className="grid grid-cols-5 gap-1">
          {SCORE_KEYS.map((k) => (
            <Link key={k} href={`/scores?k=${k}`} className="flex flex-col items-center gap-1 active:scale-95">
              <div className="relative">
                <Ring value={s.scores[k]} color={SCORE_COLOR[k]} />
                <span className="tabular absolute inset-0 flex items-center justify-center text-[14px] font-bold">{s.scores[k] ?? "–"}</span>
              </div>
              <span className="text-[11px] font-semibold text-mute">{SCORE_LABEL[k]}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
