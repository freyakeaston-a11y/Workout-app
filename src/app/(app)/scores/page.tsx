import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays } from "@/lib/macros";
import { loadScores, SCORE_COLOR, SCORE_KEYS, SCORE_LABEL, type ScoreKey } from "@/lib/scores";
import { issueOf } from "@/lib/issues";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";

const RANGES = [14, 30, 90];

export default async function ScoresPage({ searchParams }: { searchParams: Promise<{ k?: string; n?: string }> }) {
  const sp = await searchParams;
  const k: ScoreKey = (SCORE_KEYS as readonly string[]).includes(sp.k ?? "") ? (sp.k as ScoreKey) : "activity";
  const n = RANGES.includes(Number(sp.n)) ? Number(sp.n) : 30;
  const [{ supabase, user }, { todayKey, offset }] = await Promise.all([requireUser(), viewerClock()]);
  const days = await loadScores(supabase, user.id, addDays(todayKey, -(n - 1)), n, offset);
  const vals = days.map((d) => d.scores[k]).filter((v): v is number => v != null);
  const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  const half = Math.floor(days.length / 2);
  const mean = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const before = mean(days.slice(0, half).map((d) => d.scores[k]));
  const after = mean(days.slice(half).map((d) => d.scores[k]));
  const trend = before != null && after != null ? Math.round(after - before) : null;
  const color = SCORE_COLOR[k];
  const fmtDay = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

  return (
    <div>
      <PageHeader title={SCORE_LABEL[k]} back="/me" />
      <div className="space-y-5 px-4 pb-8">
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {SCORE_KEYS.map((x) => (
            <Link key={x} href={`/scores?k=${x}&n=${n}`} className={`chip shrink-0 ${x === k ? "chip-on" : ""}`}>{SCORE_LABEL[x]}</Link>
          ))}
        </div>

        <section className="card p-4">
          <div className="flex items-end justify-between">
            <div>
              <div className="text-[12px] text-mute">Average, last {n} days</div>
              <div className="font-display tabular text-[40px] leading-none font-bold" style={{ color }}>{avg ?? "–"}</div>
            </div>
            {trend != null && (
              <span className={`rounded-md px-2 py-1 text-[13px] font-bold ${trend >= 0 ? "bg-accent/15 text-accent" : "bg-danger/15 text-danger"}`}>
                {trend >= 0 ? "▲" : "▼"} {Math.abs(trend)} vs earlier
              </span>
            )}
          </div>
          <div className="mt-4 flex h-32 items-end gap-[2px]">
            {days.map((d) => {
              const v = d.scores[k];
              return (
                <Link key={d.day} href={`/me/day?d=${d.day}`} className="flex h-full flex-1 flex-col justify-end" title={`${d.day}: ${v ?? "–"}`}>
                  {d.paused ? (
                    <div className="h-1 rounded-sm bg-mute/40" />
                  ) : (
                    <div className="rounded-sm" style={{ height: `${Math.max(2, v ?? 0)}%`, background: v == null ? "var(--color-line)" : color, opacity: d.day === todayKey ? 1 : 0.8 }} />
                  )}
                </Link>
              );
            })}
          </div>
          <p className="mt-1 text-[11px] text-mute">Tap a day to change it.</p>
          <div className="mt-1 flex justify-between text-[11px] text-mute">
            <span>{fmtDay(days[0]!.day)}</span>
            <span>Today</span>
          </div>
          <div className="mt-3 flex gap-2">
            {RANGES.map((r) => (
              <Link key={r} href={`/scores?k=${k}&n=${r}`} className={`chip flex-1 justify-center ${r === n ? "chip-on" : ""}`}>{r} days</Link>
            ))}
          </div>
        </section>

        <ul className="card divide-y divide-line">
          {[...days].reverse().slice(0, 21).map((d) => (
            <li key={d.day} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-28 shrink-0 text-[13px] text-mute">{d.day === todayKey ? "Today" : fmtDay(d.day)}</span>
              <span className="min-w-0 flex-1 truncate text-[12px] text-mute">
                {d.paused ? "Paused" : ""}
                {d.issues.length ? `${d.paused ? " · " : ""}${d.issues.map((i) => issueOf(i).emoji).join(" ")}` : ""}
                {!d.paused && k === "activity" ? `${d.detail.sessions} session${d.detail.sessions === 1 ? "" : "s"}${d.detail.steps != null ? ` · ${d.detail.steps.toLocaleString()} steps` : ""}` : ""}
                {!d.paused && k === "hydration" ? `${(d.detail.water_ml / 1000).toFixed(1)} L` : ""}
                {!d.paused && k === "sleep" && d.detail.readiness != null ? `Readiness ${d.detail.readiness}` : ""}
                {!d.paused && k === "macros" && d.macros.meals.length ? `${d.macros.totals.kcal} kcal` : ""}
              </span>
              <span className="tabular w-10 text-right text-[15px] font-bold" style={{ color: d.scores[k] != null ? color : undefined }}>{d.paused ? "–" : (d.scores[k] ?? "–")}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
