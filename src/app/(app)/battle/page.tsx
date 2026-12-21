import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays } from "@/lib/macros";
import { loadScores } from "@/lib/scores";
import { signPhotos } from "@/lib/photos";
import { mySettings } from "@/lib/my-settings";
import { BATTLE_LABEL, battleRivals, battleTips, rivalScores, tally, weeksOf } from "@/lib/battle";
import { PageHeader } from "@/components/page-header";
import { BattlePicker } from "@/components/battle-picker";
import { Bars, LineCompare, VersusBar, shortDay, weekLabel } from "@/components/charts";

export const dynamic = "force-dynamic";

const ME = "var(--color-accent)";
const THEM = "var(--color-run)";

/** You vs one person: who's ahead, the last four weeks for both of you, and what would help. */
export default async function BattlePage() {
  const [{ supabase, user }, { todayKey, offset }] = await Promise.all([requireUser(), viewerClock()]);
  const first = addDays(todayKey, -28);
  const [rivals, settings, mine, { data: me }] = await Promise.all([
    battleRivals(supabase, user.id),
    mySettings(supabase, user.id).catch(() => null),
    loadScores(supabase, user.id, first, 28, offset),
    supabase.from("profiles").select("display_name, avatar_path, water_goal_ml").eq("id", user.id).single(),
  ]);
  const rivalId = settings?.battle_with && rivals.some((r) => r.id === settings.battle_with) ? settings.battle_with : (rivals[0]?.id ?? null);
  const [theirs, photos] = await Promise.all([
    rivalId ? rivalScores(rivals, rivalId, first, 28, offset) : Promise.resolve(null),
    signPhotos(rivals.map((r) => r.avatar_path)),
  ]);
  const rival = rivals.find((r) => r.id === rivalId) ?? null;
  const name = rival?.display_name.split(" ")[0] ?? "Them";

  if (!rival || !theirs) {
    return (
      <div>
        <PageHeader title="Battle" back="/me" />
        <div className="space-y-3 px-4 pb-8 text-[14px] leading-relaxed">
          <p>Battle puts you against a friend on macros, water, activity and sleep. Each of you is scored against your own targets, so it&apos;s fair whatever you&apos;re working towards.</p>
          <p className="text-mute">You can battle anyone who shares their <b>Scores</b> with you. Ask them to open your profile in their Friends tab and switch Scores on (Level 1 includes it).</p>
          <Link href="/friends" className="btn btn-primary w-full">Find friends</Link>
        </div>
      </div>
    );
  }

  const week = tally(mine.slice(-7), theirs.slice(-7));
  const month = tally(mine, theirs);
  const mw = weeksOf(mine);
  const tw = weeksOf(theirs);
  const weekLabels = mw.map((w) => weekLabel(w.start));
  const last14 = mine.slice(-14);
  const tips = battleTips(mw, tw, name, Number(me?.water_goal_ml) || 2000);
  const lastMine = mw[mw.length - 1]!;
  const lastTheirs = tw[tw.length - 1]!;

  return (
    <div>
      <PageHeader title="Battle" back="/me" />
      <div className="space-y-5 px-4 pb-10">
        {rivals.length > 1 && <BattlePicker rivals={rivals.map((r) => ({ id: r.id, name: r.display_name, avatar: r.avatar_path ? (photos.get(r.avatar_path) ?? null) : null }))} current={rivalId} />}

        <section className="card p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-[20px] font-bold">You vs {name}</h2>
            <span className="text-[11px] text-mute">Each against their own targets</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-center">
            {[
              { label: "Last 7 days", t: week },
              { label: "Last 4 weeks", t: month },
            ].map(({ label, t }) => (
              <div key={label} className="bg-raised/60 py-3">
                <div className="font-display tabular text-[30px] leading-none font-bold">{t.me}<span className="px-1.5 text-mute">–</span>{t.them}</div>
                <div className="mt-1 text-[11px] text-mute">{label}</div>
              </div>
            ))}
          </div>
          <table className="mt-3 w-full text-[13px]">
            <thead>
              <tr className="text-[11px] text-mute"><th className="py-1 text-left font-semibold">7 days</th><th className="font-semibold">You</th><th className="font-semibold">{name}</th></tr>
            </thead>
            <tbody>
              {week.rows.map((r) => (
                <tr key={r.key} className="border-t border-line">
                  <td className="py-1.5">{BATTLE_LABEL[r.key]}</td>
                  <td className={`tabular text-center ${r.winner === "me" ? "font-bold text-accent" : ""}`}>{r.me ?? "–"}</td>
                  <td className={`tabular text-center ${r.winner === "them" ? "font-bold text-run" : ""}`}>{r.them ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {tips.length > 0 && (
          <section className="card space-y-2.5 p-4">
            <h2 className="flex items-center gap-1.5 text-[15px] font-bold"><Lightbulb size={16} className="text-meal" /> What would help</h2>
            <ul className="space-y-2">
              {tips.map((t) => <li key={t} className="border-l-2 border-meal/60 pl-3 text-[13px] leading-snug">{t}</li>)}
            </ul>
          </section>
        )}

        <section className="card space-y-4 p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-[19px] font-bold">Activity</h2>
            <Legend name={name} />
          </div>
          <div>
            <div className="mb-1 text-[12px] font-semibold text-mute">Weekly activity score</div>
            <LineCompare labels={weekLabels} range={[0, 100]} series={[{ label: "You", color: ME, values: mw.map((w) => w.activity) }, { label: name, color: THEM, values: tw.map((w) => w.activity) }]} />
          </div>
          <div>
            <div className="mb-1 text-[12px] font-semibold text-mute">Sessions per week</div>
            <LineCompare labels={weekLabels} range={[0, Math.max(3, ...mw.map((w) => w.sessions), ...tw.map((w) => w.sessions)) + 1]} series={[{ label: "You", color: ME, values: mw.map((w) => w.sessions) }, { label: name, color: THEM, values: tw.map((w) => w.sessions) }]} height={90} />
          </div>
          <VersusBar label="Average steps, last 7 days" me={lastMine.steps} them={lastTheirs.steps} meColor={ME} themColor={THEM} />
        </section>

        <section className="card space-y-4 p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-[19px] font-bold">Macros</h2>
            <Legend name={name} />
          </div>
          <div>
            <div className="mb-1 text-[12px] font-semibold text-mute">Weekly macro score (how close to targets)</div>
            <LineCompare labels={weekLabels} range={[0, 100]} series={[{ label: "You", color: ME, values: mw.map((w) => w.macros) }, { label: name, color: THEM, values: tw.map((w) => w.macros) }]} />
          </div>
          <div>
            <div className="mb-1 text-[12px] font-semibold text-mute">Protein, % of target</div>
            <LineCompare labels={weekLabels} range={[0, Math.max(120, ...mw.map((w) => w.protein_pct ?? 0), ...tw.map((w) => w.protein_pct ?? 0))]} series={[{ label: "You", color: ME, values: mw.map((w) => w.protein_pct) }, { label: name, color: THEM, values: tw.map((w) => w.protein_pct) }]} height={90} unit="%" />
          </div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <Stat label="Days on target (7 days)" me={`${lastMine.hit}`} them={`${lastTheirs.hit}`} />
            <Stat label="Days logged (7 days)" me={`${lastMine.logged}`} them={`${lastTheirs.logged}`} />
          </div>
        </section>

        <section className="card space-y-3 p-4">
          <h2 className="font-display text-[19px] font-bold">Water</h2>
          <VersusBar label="Average a day, last 7 days" me={lastMine.water_ml} them={lastTheirs.water_ml} meColor={ME} themColor={THEM} unit=" ml" />
          <div>
            <div className="mb-1 text-[12px] font-semibold text-mute">Your last 14 days</div>
            <Bars values={last14.map((d) => (d.detail.water_ml > 0 ? d.detail.water_ml : null))} labels={last14.map((d) => shortDay(d.day))} color="var(--color-swim)" goal={Number(me?.water_goal_ml) || 2000} />
          </div>
        </section>

        <section className="card space-y-3 p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-[19px] font-bold">Sleep</h2>
            <Legend name={name} />
          </div>
          <LineCompare labels={weekLabels} range={[40, 100]} series={[{ label: "You", color: ME, values: mw.map((w) => w.sleep) }, { label: name, color: THEM, values: tw.map((w) => w.sleep) }]} height={100} />
        </section>
      </div>
    </div>
  );
}

function Legend({ name }: { name: string }) {
  return (
    <span className="flex items-center gap-3 text-[11px] text-mute">
      <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: ME }} />You</span>
      <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: THEM }} />{name}</span>
    </span>
  );
}

function Stat({ label, me, them }: { label: string; me: string; them: string }) {
  return (
    <div className="bg-raised/60 py-2.5">
      <div className="tabular text-[17px] font-bold"><span className="text-accent">{me}</span><span className="px-1 text-mute">·</span><span className="text-run">{them}</span></div>
      <div className="text-[11px] text-mute">{label}</div>
    </div>
  );
}
