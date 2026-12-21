import Link from "next/link";
import { cookies } from "next/headers";
import { ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays, dayKeyOf } from "@/lib/macros";
import { loadScores, SCORE_COLOR, STEP_GOAL } from "@/lib/scores";
import { kindOf } from "@/lib/activities";
import { QUICK_COOKIE, quickOf } from "@/lib/my-settings";
import { PageHeader } from "@/components/page-header";
import { StepsForm } from "@/components/hub-bits";
import { Bars, shortDay, weekLabel } from "@/components/charts";

export const dynamic = "force-dynamic";

const minutesOf = (a: { type: string; data: unknown }) => {
  const d = (a.data ?? {}) as Record<string, unknown>;
  const m = Number(d.duration_min ?? d.minutes ?? (d.duration_s != null ? Number(d.duration_s) / 60 : NaN));
  return Number.isFinite(m) && m > 0 ? m : null;
};
const typeLabel = (a: { type: string; data: unknown }) => {
  if (a.type === "activity") return kindOf(String(((a.data ?? {}) as Record<string, unknown>).kind ?? "other")).label;
  return a.type === "workout" ? "Gym" : a.type === "run" ? "Run" : a.type === "swim" ? "Swim" : a.type;
};

/** Activity: quick ways to log, today's steps and sessions, and the last four weeks. */
export default async function ActivityHub() {
  const [{ supabase, user }, { todayKey, offset, startOfDay }, jar] = await Promise.all([requireUser(), viewerClock(), cookies()]);
  const first = addDays(todayKey, -27);
  const [days, { data: acts }] = await Promise.all([
    loadScores(supabase, user.id, first, 28, offset),
    supabase.from("activities").select("id, type, title, performed_at, data").eq("user_id", user.id).in("type", ["workout", "run", "swim", "activity"]).gte("performed_at", new Date(startOfDay.getTime() - 27 * 86400000).toISOString()).order("performed_at", { ascending: false }),
  ]);
  const quick = quickOf(jar.get(QUICK_COOKIE)?.value);
  const today = days[days.length - 1]!;
  const last14 = days.slice(-14);
  const todays = (acts ?? []).filter((a) => dayKeyOf(a.performed_at, offset) === todayKey);
  const weeks = [0, 1, 2, 3].map((w) => {
    const start = addDays(first, w * 7);
    const end = addDays(start, 7);
    const list = (acts ?? []).filter((a) => {
      const d = dayKeyOf(a.performed_at, offset);
      return d >= start && d < end;
    });
    return { start, sessions: list.length, minutes: Math.round(list.reduce((n, a) => n + (minutesOf(a) ?? 0), 0)) };
  });
  const mix = new Map<string, { n: number; min: number }>();
  for (const a of acts ?? []) {
    const k = typeLabel(a);
    const cur = mix.get(k) ?? { n: 0, min: 0 };
    mix.set(k, { n: cur.n + 1, min: cur.min + (minutesOf(a) ?? 0) });
  }
  const mixList = [...mix.entries()].sort((a, b) => b[1].n - a[1].n);
  const mixMax = Math.max(1, ...mixList.map(([, v]) => v.n));
  const stepDays = last14.slice(0, -1).map((d) => d.detail.steps).filter((x): x is number => x != null);
  const avgSteps = stepDays.length ? Math.round(stepDays.reduce((a, b) => a + b, 0) / stepDays.length) : null;

  return (
    <div>
      <PageHeader title="Activity" back="/me" />
      <div className="space-y-4 px-4 pb-10">
        <div className="grid grid-cols-3 gap-2">
          {quick.map((q) => (
            <Link key={q.key} href={q.href} className="card flex h-16 items-center justify-center text-[14px] font-semibold active:scale-[0.97]">{q.label}</Link>
          ))}
          <Link href="/log" className="flex h-16 items-center justify-center bg-raised text-[13px] font-semibold text-mute">Everything else</Link>
        </div>

        <StepsForm day={todayKey} steps={today.detail.steps} from={today.detail.steps_from} />

        <section className="card p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[15px] font-bold">Today</h2>
            <span className="tabular text-[13px] text-mute">Score {today.scores.activity ?? "–"}</span>
          </div>
          {todays.length ? (
            <ul className="mt-2 divide-y divide-line">
              {todays.map((a) => (
                <li key={a.id}>
                  <Link href={`/activity/${a.id}`} className="flex items-center gap-2 py-2.5 text-[14px]">
                    <span className="flex-1 font-semibold">{a.title}</span>
                    <span className="text-[12px] text-mute">{[typeLabel(a), minutesOf(a) ? `${Math.round(minutesOf(a)!)} min` : null].filter(Boolean).join(" · ")}</span>
                    <ChevronRight size={15} className="text-mute" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-[13px] text-mute">Nothing logged yet today.</p>
          )}
        </section>

        <section className="card space-y-4 p-4">
          <h2 className="font-display text-[19px] font-bold">Last two weeks</h2>
          <div>
            <div className="mb-1 text-[12px] font-semibold text-mute">Activity score</div>
            <Bars values={last14.map((d) => d.scores.activity)} labels={last14.map((d) => shortDay(d.day))} color={SCORE_COLOR.activity} highlightLast />
          </div>
          <div>
            <div className="mb-1 flex justify-between text-[12px] font-semibold text-mute"><span>Steps</span><span className="tabular">{avgSteps != null ? `Average ${avgSteps.toLocaleString("en-GB")}` : ""}</span></div>
            <Bars values={last14.map((d) => d.detail.steps)} labels={last14.map((d) => shortDay(d.day))} color="var(--color-lift)" goal={STEP_GOAL} highlightLast />
          </div>
        </section>

        <section className="card space-y-4 p-4">
          <h2 className="font-display text-[19px] font-bold">Last four weeks</h2>
          <div className="grid grid-cols-4 gap-2 text-center">
            {weeks.map((w) => (
              <div key={w.start} className="bg-raised/60 py-2">
                <div className="font-display tabular text-[20px] font-bold">{w.sessions}</div>
                <div className="tabular text-[10px] text-mute">{w.minutes ? `${w.minutes} min` : "sessions"}</div>
                <div className="text-[10px] text-mute">{weekLabel(w.start)}</div>
              </div>
            ))}
          </div>
          {mixList.length > 0 && (
            <div className="space-y-2">
              <div className="text-[12px] font-semibold text-mute">Your mix</div>
              {mixList.map(([k, v]) => (
                <div key={k} className="flex items-center gap-3 text-[13px]">
                  <span className="w-20 truncate">{k}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-run" style={{ width: `${(100 * v.n) / mixMax}%` }} /></div>
                  <span className="tabular w-16 text-right text-mute">{v.n}× {v.min ? `${Math.round(v.min)}m` : ""}</span>
                </div>
              ))}
            </div>
          )}
          <Link href="/stats#exercise" className="flex items-center justify-between bg-raised px-3 py-2.5 text-[13px] font-semibold">Exercise analytics in Stats <ChevronRight size={15} /></Link>
        </section>
      </div>
    </div>
  );
}
