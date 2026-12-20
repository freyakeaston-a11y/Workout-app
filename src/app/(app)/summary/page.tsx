import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays } from "@/lib/macros";
import { loadScores, SCORE_COLOR } from "@/lib/scores";
import { hoursMinutes } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { SummaryCard } from "@/components/summary-card";

export const dynamic = "force-dynamic";

const n = (v: number | null | undefined, unit = "") => (v == null ? "–" : `${Math.round(v).toLocaleString()}${unit}`);
const vs = (have: number, target: number | null | undefined, unit = "") => (target ? `${Math.round(have)} / ${target}${unit}` : `${Math.round(have)}${unit}`);

/** Health summary: sleep, macros, activity and hydration, today and over the last two weeks. */
export default async function SummaryPage() {
  const [{ supabase, user }, { todayKey, offset }] = await Promise.all([requireUser(), viewerClock()]);
  const days = await loadScores(supabase, user.id, addDays(todayKey, -13), 14, offset);
  const t = days[days.length - 1]!;
  const y = days[days.length - 2]!;
  const pts = (k: "sleep" | "macros" | "activity" | "hydration") => days.map((d) => ({ day: d.day, value: d.scores[k], paused: d.paused }));
  const m = t.macros.totals;
  const tg = t.macros.targets;
  return (
    <div>
      <PageHeader title="Health summary" back="/me" />
      <div className="space-y-4 px-4 pb-8">
        <SummaryCard
          title="Sleep"
          color={SCORE_COLOR.sleep}
          value={n(t.detail.sleep_score ?? t.scores.sleep)}
          lines={[
            { label: "Slept", value: t.detail.sleep_minutes ? hoursMinutes(t.detail.sleep_minutes) : "–" },
            { label: "Readiness", value: n(t.detail.readiness) },
            { label: "Night before", value: y.detail.sleep_minutes ? hoursMinutes(y.detail.sleep_minutes) : "–" },
            { label: "Score yesterday", value: n(y.detail.sleep_score ?? y.scores.sleep) },
          ]}
          points={pts("sleep")}
          href="/scores?k=sleep"
          today={todayKey}
        />
        <SummaryCard
          title="Macros"
          color={SCORE_COLOR.macros}
          value={n(t.scores.macros)}
          lines={[
            { label: "Calories", value: vs(m.kcal, tg.kcal) },
            { label: "Protein", value: vs(m.protein_g, tg.protein_g, "g") },
            { label: "Carbs", value: vs(m.carbs_g, tg.carbs_g, "g") },
            { label: "Fat", value: vs(m.fat_g, tg.fat_g, "g") },
            { label: "Fibre", value: vs(m.fibre_g ?? 0, tg.fibre_g, "g") },
            { label: "Meals logged", value: String(t.macros.meals.length) },
          ]}
          points={pts("macros")}
          href="/scores?k=macros"
          today={todayKey}
        />
        <SummaryCard
          title="Activity"
          color={SCORE_COLOR.activity}
          value={n(t.scores.activity)}
          lines={[
            { label: "Sessions", value: String(t.detail.sessions) },
            { label: "Load", value: `${t.detail.load} / 45` },
            { label: "Steps", value: t.detail.steps != null ? `${t.detail.steps.toLocaleString()} / 8,000` : "no device" },
            { label: "Yesterday", value: n(y.scores.activity) },
          ]}
          points={pts("activity")}
          href="/scores?k=activity"
          today={todayKey}
        />
        <SummaryCard
          title="Hydration"
          color={SCORE_COLOR.hydration}
          value={n(t.scores.hydration)}
          lines={[
            { label: "Today", value: `${(t.detail.water_ml / 1000).toFixed(2)} / ${(t.detail.water_goal / 1000).toFixed(1)} L` },
            { label: "Yesterday", value: `${(y.detail.water_ml / 1000).toFixed(2)} L` },
          ]}
          points={pts("hydration")}
          href="/scores?k=hydration"
          today={todayKey}
        />
      </div>
    </div>
  );
}
