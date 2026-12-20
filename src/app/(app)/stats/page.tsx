import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays } from "@/lib/macros";
import { loadScores } from "@/lib/scores";
import { featureOn } from "@/lib/features";
import { DAILY_INPUTS, FEELINGS } from "@/lib/daily";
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
  const checkins = days.filter((d) => d.checkin?.done || Object.keys(d.detail.feelings).length > 0);
  const count = (pick: (d: (typeof days)[0]) => string[]) => {
    const m = new Map<string, number>();
    for (const d of checkins) for (const x of pick(d)) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const topIn = count((d) => [...(d.checkin?.inputs ?? []), ...DAILY_INPUTS.filter((k) => k.habit(d.detail.inputs[k.key]) === true).map((k) => k.habitLabel)]);
  const topOut = count((d) => [...(d.checkin?.outputs ?? []), ...FEELINGS.filter((f) => (d.detail.feelings[f.key] ?? 0) >= 4).map((f) => f.high)]);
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
        {!featureOn(p?.features, "stats") && <FeatureOff feature="stats" text="Turn on Stats to get a notification when a new insight appears." />}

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
            ...FEELINGS.map((f) => [f.label, avg(days.map((d) => d.detail.feelings[f.key])), days.filter((d) => d.detail.feelings[f.key] != null).length] as const),
            ["Energy", avg(days.map((d) => d.checkin?.energy)), days.filter((d) => d.checkin?.energy != null).length] as const,
            ["Fun", avg(days.map((d) => d.detail.fun)), days.filter((d) => d.detail.fun != null).length] as const,
          ].filter(([, v]) => v !== "–").map(([l, v, c]) => (
            <div key={l} className="card p-3">
              <div className="truncate text-[11px] text-mute">{l}</div>
              <div className="font-display tabular text-[24px] font-bold">{v}</div>
              <div className="text-[11px] text-mute">of 5, {c} days</div>
            </div>
          ))}
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-[18px] font-bold">What drives how you feel</h2>
          {insights.length === 0 ? (
            <p className="card p-4 text-[14px] text-mute">
              {checkins.length < 8 ? `Insights start after a couple of weeks of rating how you feel (${checkins.length} days so far). Each habit needs at least 4 days with it and 4 without.` : "No strong patterns yet. Keep checking in: patterns show up as more days come in."}
            </p>
          ) : (
            <ul className="space-y-2">
              {insights.slice(0, 12).map((x) => (
                <li key={x.key} className="card flex gap-3 p-3.5">
                  <Lightbulb size={17} className={`mt-0.5 shrink-0 ${x.withRate > x.withoutRate === ["Calm", "Happy", "Focused", "Motivated", "Body feels good", "A fun day"].includes(x.output) ? "text-accent" : "text-meal"}`} />
                  <div className="text-[14px]">
                    {x.text}
                    <div className="mt-0.5 text-[11px] text-mute">From {x.n} days. A pattern, not proof of cause.</div>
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
