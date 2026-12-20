import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays } from "@/lib/macros";
import { loadScores } from "@/lib/scores";
import { featureOn } from "@/lib/features";
import { findInsights, wellbeingOf } from "@/lib/insights";
import { SideMenu } from "@/components/side-menu";
import { FeatureOff } from "@/components/feature-off";

export const dynamic = "force-dynamic";

function Bars({ values, color, max = 100 }: { values: (number | null)[]; color: string; max?: number }) {
  return (
    <div className="flex h-24 items-end gap-[2px]">
      {values.map((v, i) => (
        <div key={i} className="flex h-full flex-1 flex-col justify-end">
          <div className="rounded-sm" style={{ height: v == null ? "2px" : `${Math.max(4, (v / max) * 100)}%`, background: v == null ? "var(--color-line)" : color }} />
        </div>
      ))}
    </div>
  );
}

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const sp = await searchParams;
  const n = [30, 90].includes(Number(sp.n)) ? Number(sp.n) : 30;
  const [{ supabase, user }, { todayKey, offset }] = await Promise.all([requireUser(), viewerClock()]);
  const [{ data: p }, days, longDays] = await Promise.all([
    supabase.from("profiles").select("features, input_options, output_options").eq("id", user.id).single(),
    loadScores(supabase, user.id, addDays(todayKey, -(n - 1)), n, offset),
    loadScores(supabase, user.id, addDays(todayKey, -119), 120, offset),
  ]);
  const inputs = (p?.input_options as string[] | null) ?? [];
  const outputs = (p?.output_options as string[] | null) ?? [];
  const insights = findInsights(longDays, inputs, outputs);
  const wb = days.map((d) => wellbeingOf(d, inputs));
  const wbVals = wb.filter((v): v is number => v != null);
  const checkins = days.filter((d) => d.checkin?.done);
  const count = (pick: (d: (typeof days)[0]) => string[]) => {
    const m = new Map<string, number>();
    for (const d of checkins) for (const x of pick(d)) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const topIn = count((d) => d.checkin?.inputs ?? []);
  const topOut = count((d) => d.checkin?.outputs ?? []);
  const avg = (xs: (number | null | undefined)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : "–"; };

  return (
    <div>
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-bg/85 px-4 pt-3 pb-3 backdrop-blur-xl">
        <SideMenu />
        <h1 className="font-display flex-1 text-[26px] font-bold">Stats</h1>
        <div className="flex rounded-lg border border-line p-0.5 text-[12px] font-semibold">
          {[30, 90].map((x) => <Link key={x} href={`/stats?n=${x}`} className={`rounded-md px-2.5 py-1 ${x === n ? "bg-ink text-bg" : "text-mute"}`}>{x} days</Link>)}
        </div>
      </header>
      <div className="space-y-4 px-4 pb-8">
        {(!featureOn(p?.features, "checkin") || !featureOn(p?.features, "stats")) && (
          <FeatureOff feature={!featureOn(p?.features, "checkin") ? "checkin" : "stats"} text={!featureOn(p?.features, "checkin") ? "Insights come from the daily check-in. Turn it on to start collecting." : "Turn on Stats to get a notification when a new insight appears."} />
        )}

        <section className="card p-4">
          <div className="flex items-end justify-between">
            <div>
              <div className="text-[12px] text-mute">Wellbeing score, average</div>
              <div className="font-display tabular text-[36px] leading-none font-bold text-accent">{wbVals.length ? Math.round(wbVals.reduce((a, b) => a + b, 0) / wbVals.length) : "–"}</div>
            </div>
            <div className="text-right text-[11px] text-mute">Your habits, sleep, water,<br />activity and fun. Days with<br />no data are left out.</div>
          </div>
          <div className="mt-3"><Bars values={wb} color="var(--color-accent)" /></div>
        </section>

        <section className="grid grid-cols-3 gap-2">
          {[
            ["Energy", avg(checkins.map((d) => d.checkin?.energy)), "of 5"],
            ["Anxiety", avg(checkins.map((d) => d.checkin?.anxiety)), "of 5"],
            ["Fun", avg(checkins.map((d) => d.detail.fun)), "of 5"],
          ].map(([l, v, u]) => (
            <div key={l} className="card p-3">
              <div className="text-[11px] text-mute">{l}</div>
              <div className="font-display tabular text-[24px] font-bold">{v}</div>
              <div className="text-[11px] text-mute">{u}, {checkins.length} check-ins</div>
            </div>
          ))}
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-[18px] font-bold">What drives how you feel</h2>
          {insights.length === 0 ? (
            <p className="card p-4 text-[14px] text-mute">
              {checkins.length < 8 ? `Insights start after a couple of weeks of check-ins (${checkins.length} so far). Each habit needs at least 4 days with it and 4 without.` : "No strong patterns yet. Keep checking in: patterns show up as more days come in."}
            </p>
          ) : (
            <ul className="space-y-2">
              {insights.slice(0, 12).map((x) => (
                <li key={x.key} className="card flex gap-3 p-3.5">
                  <Lightbulb size={17} className={`mt-0.5 shrink-0 ${x.withRate > x.withoutRate === ["Calm", "Happy", "Focused", "A fun day"].includes(x.output) ? "text-emerald-400" : "text-meal"}`} />
                  <div className="text-[14px]">
                    {x.text}
                    <div className="mt-0.5 text-[11px] text-mute">From {x.n} check-in days. A pattern, not proof of cause.</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {(topIn.length > 0 || topOut.length > 0) && (
          <section className="grid grid-cols-2 gap-2">
            {[["Most done", topIn], ["Felt most", topOut]].map(([title, list]) => (
              <div key={title as string} className="card p-3">
                <div className="mb-1.5 text-[12px] font-semibold text-mute">{title as string}</div>
                <ul className="space-y-1">
                  {(list as [string, number][]).slice(0, 6).map(([k, c]) => (
                    <li key={k} className="flex justify-between gap-2 text-[13px]"><span className="truncate">{k}</span><span className="tabular text-mute">{c}</span></li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
