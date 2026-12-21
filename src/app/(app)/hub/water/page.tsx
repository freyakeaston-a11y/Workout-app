import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays, dayKeyOf } from "@/lib/macros";
import { PageHeader } from "@/components/page-header";
import { WaterTracker } from "@/components/water-tracker";
import { Bars, shortDay } from "@/components/charts";

export const dynamic = "force-dynamic";

/** Water: add a glass, today's total, and the last two weeks. */
export default async function WaterHub() {
  const [{ supabase, user }, { todayKey, offset, startOfDay }] = await Promise.all([requireUser(), viewerClock()]);
  const first = addDays(todayKey, -13);
  const since = new Date(startOfDay.getTime() - 13 * 86400000).toISOString();
  const [{ data: logs }, { data: p }] = await Promise.all([
    supabase.from("water_logs").select("id, ml, at").eq("user_id", user.id).gte("at", since).order("at"),
    supabase.from("profiles").select("water_goal_ml, glass_sizes").eq("id", user.id).single(),
  ]);
  const goal = Number(p?.water_goal_ml) || 2000;
  const days = Array.from({ length: 14 }, (_, i) => addDays(first, i));
  const byDay = days.map((d) => (logs ?? []).filter((l) => dayKeyOf(l.at, offset) === d).reduce((n, l) => n + l.ml, 0));
  const today = (logs ?? []).filter((l) => dayKeyOf(l.at, offset) === todayKey);
  const past = byDay.slice(0, -1);
  const tracked = past.filter((v) => v > 0);
  const avg = tracked.length ? Math.round(tracked.reduce((a, b) => a + b, 0) / tracked.length) : null;
  const hitDays = past.filter((v) => v >= goal).length;
  let streak = 0;
  for (let i = byDay.length - 2; i >= 0 && byDay[i]! >= goal; i--) streak++;
  // When in the day you drink, over the fortnight.
  const parts = [
    { label: "Morning", from: 0, to: 12 },
    { label: "Afternoon", from: 12, to: 17 },
    { label: "Evening", from: 17, to: 24 },
  ].map((part) => ({
    ...part,
    ml: (logs ?? []).filter((l) => {
      const h = new Date(new Date(l.at).getTime() - offset * 60000).getUTCHours();
      return h >= part.from && h < part.to;
    }).reduce((n, l) => n + l.ml, 0),
  }));
  const partTotal = parts.reduce((n, x) => n + x.ml, 0);

  return (
    <div>
      <PageHeader title="Water" back="/me" />
      <div className="space-y-4 px-4 pb-10">
        <WaterTracker logs={today.map((l) => ({ id: l.id, ml: l.ml }))} goal={goal} glasses={[250, 500, 1000, ...((p?.glass_sizes as number[] | null) ?? []).filter((g) => ![250, 500, 1000].includes(g))].slice(0, 4)} />

        <section className="card space-y-3 p-4">
          <h2 className="font-display text-[19px] font-bold">Last two weeks</h2>
          <Bars values={byDay.map((v) => (v > 0 ? v : null))} labels={days.map(shortDay)} color="var(--color-swim)" goal={goal} unit=" ml" highlightLast />
          <div className="grid grid-cols-3 gap-2 text-center">
            <Tile value={avg != null ? `${(avg / 1000).toFixed(1)} L` : "–"} label="Average a day" />
            <Tile value={`${hitDays}/13`} label="Days on goal" />
            <Tile value={`${streak}`} label={streak === 1 ? "Day streak" : "Day streak"} />
          </div>
        </section>

        {partTotal > 0 && (
          <section className="card space-y-2.5 p-4">
            <h2 className="text-[15px] font-bold">When you drink</h2>
            {parts.map((x) => (
              <div key={x.label} className="flex items-center gap-3 text-[13px]">
                <span className="w-20 text-mute">{x.label}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-swim" style={{ width: `${(100 * x.ml) / partTotal}%` }} /></div>
                <span className="tabular w-10 text-right font-semibold">{Math.round((100 * x.ml) / partTotal)}%</span>
              </div>
            ))}
            {parts[0]!.ml / partTotal < 0.25 && <p className="text-[12px] text-mute">Most of your water comes later in the day. A big glass with breakfast makes the goal much easier.</p>}
          </section>
        )}
      </div>
    </div>
  );
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div className="bg-raised/60 py-2.5">
      <div className="font-display tabular text-[20px] font-bold">{value}</div>
      <div className="text-[11px] text-mute">{label}</div>
    </div>
  );
}
