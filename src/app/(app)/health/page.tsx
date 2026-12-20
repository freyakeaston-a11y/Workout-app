import { after } from "next/server";
import { Footprints, HeartPulse, Moon } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncHealth } from "@/lib/athletedata";
import { PageHeader } from "@/components/page-header";
import { HealthPanel } from "@/components/health-panel";
import { hoursMinutes } from "@/lib/format";
import { viewerClock } from "@/lib/time";

export const dynamic = "force-dynamic";

type Day = {
  day: string;
  sleep_minutes: number | null;
  sleep_score: number | null;
  readiness_score?: number | null;
  bedtime: string | null;
  steps: number | null;
  deep_minutes: number | null;
  rem_minutes: number | null;
  light_minutes: number | null;
  awake_minutes: number | null;
  efficiency: number | null;
  resting_hr: number | null;
  source: string | null;
};

const STAGES = [
  ["deep_minutes", "Deep", "#7f97b8"],
  ["rem_minutes", "REM", "#9cc3d6"],
  ["light_minutes", "Light", "#c8d6e6"],
  ["awake_minutes", "Awake", "#e5cf94"],
] as const;

function dayLabel(day: string, today: string) {
  if (day === today) return "Today";
  return new Date(day + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric" });
}

export default async function HealthPage({ searchParams }: { searchParams: Promise<{ health?: string; msg?: string }> }) {
  const sp = await searchParams;
  const [{ supabase, user }, { todayKey }] = await Promise.all([requireUser(), viewerClock()]);
  const [{ data: rows }, { data: integ }] = await Promise.all([
    supabase.from("daily_health").select("*").eq("user_id", user.id).order("day", { ascending: false }).limit(14),
    createAdminClient().from("integrations").select("last_synced_at, last_error, state").eq("user_id", user.id).eq("provider", "athletedata").maybeSingle(),
  ]);
  const days = (rows ?? []) as Day[];
  const connected = !!(integ?.state as { tokens?: unknown } | null)?.tokens;

  // Refresh in the background if the last sync is over 3 hours old; the numbers appear next visit.
  const stale = !integ?.last_synced_at || Date.now() - new Date(integ.last_synced_at).getTime() > 3 * 3600000;
  if (connected && stale) after(() => syncHealth(user.id, 3).then(() => undefined).catch(() => undefined));

  const today = days.find((d) => d.day === todayKey);
  const night = days.find((d) => d.sleep_minutes);
  const week = days.filter((d) => d.steps != null).slice(0, 7);
  const avgSteps = week.length ? Math.round(week.reduce((n, d) => n + (d.steps ?? 0), 0) / week.length) : null;
  const stageTotal = night ? STAGES.reduce((n, [k]) => n + (night[k] ?? 0), 0) : 0;

  return (
    <div>
      <PageHeader title="Sleep and steps" back="/me" />
      <div className="space-y-4 px-4 pb-8">
        <div className="grid grid-cols-2 gap-3">
          <div className="card p-4">
            <div className="flex items-center gap-1.5 text-[12px] text-mute"><Footprints size={14} className="text-run" /> Steps today</div>
            <div className="font-display tabular mt-1 text-[30px] font-bold">{today?.steps != null ? today.steps.toLocaleString() : "–"}</div>
            <div className="text-[12px] text-mute">{avgSteps != null ? `${avgSteps.toLocaleString()} a day this week` : "No step data yet"}</div>
          </div>
          <div className="card p-4">
            <div className="flex items-center gap-1.5 text-[12px] text-mute"><Moon size={14} className="text-swim" /> Last night</div>
            <div className="font-display tabular mt-1 text-[30px] font-bold">{night?.sleep_minutes ? hoursMinutes(night.sleep_minutes) : "–"}</div>
            <div className="text-[12px] text-mute">{night?.sleep_score != null ? `Sleep score ${night.sleep_score}${night.readiness_score != null ? ` · Readiness ${night.readiness_score}` : ""}` : night ? dayLabel(night.day, todayKey) : "No sleep data yet"}</div>
          </div>
        </div>

        {night && stageTotal > 0 && (
          <section className="card space-y-3 p-4">
            <div className="flex items-baseline justify-between">
              <h2 className="text-[15px] font-semibold">Sleep stages</h2>
              <span className="text-[12px] text-mute">{dayLabel(night.day, todayKey)}</span>
            </div>
            <div className="flex h-3 overflow-hidden rounded-full bg-raised">
              {STAGES.map(([k, , color]) => (night[k] ? <div key={k} style={{ width: `${(night[k]! / stageTotal) * 100}%`, background: color }} /> : null))}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {STAGES.map(([k, label, color]) => (
                <div key={k}>
                  <div className="flex items-center gap-1 text-[11px] text-mute"><span className="h-2 w-2 rounded-full" style={{ background: color }} />{label}</div>
                  <div className="tabular text-[15px] font-semibold">{night[k] != null ? hoursMinutes(night[k]!) : "–"}</div>
                </div>
              ))}
            </div>
            <div className="flex gap-4 border-t border-line pt-3 text-[13px] text-mute">
              {night.bedtime && <span>Asleep {new Date(night.bedtime).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>}
              {night.efficiency != null && <span>Efficiency {night.efficiency}%</span>}
              {night.resting_hr != null && <span className="flex items-center gap-1"><HeartPulse size={13} /> {night.resting_hr} bpm</span>}
            </div>
          </section>
        )}

        {days.length > 0 && (
          <section className="card px-4">
            <div className="grid grid-cols-[64px_1fr_1fr_1fr] gap-2 border-b border-line py-2 text-[11px] text-mute">
              <span>Day</span><span>Sleep</span><span>Deep</span><span className="text-right">Steps</span>
            </div>
            <ul className="divide-y divide-line">
              {days.map((d) => (
                <li key={d.day} className="tabular grid grid-cols-[64px_1fr_1fr_1fr] items-center gap-2 py-2.5 text-[14px]">
                  <span className="font-semibold">{dayLabel(d.day, todayKey)}</span>
                  <span>{d.sleep_minutes ? hoursMinutes(d.sleep_minutes) : "–"}{d.sleep_score != null && <span className="text-mute"> · {d.sleep_score}</span>}</span>
                  <span>{d.deep_minutes != null ? hoursMinutes(d.deep_minutes) : "–"}</span>
                  <span className="text-right">{d.steps?.toLocaleString() ?? "–"}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <HealthPanel
          connected={connected}
          lastSynced={integ?.last_synced_at ?? null}
          lastError={integ?.last_error ?? null}
          todayKey={todayKey}
          notes={((integ?.state as { last_notes?: string[] } | null)?.last_notes ?? [])}
          flash={sp.health === "connected" ? "Connected to athletedata. Your data is syncing now." : sp.health === "error" ? `Couldn't connect: ${sp.msg ?? "unknown error"}` : null}
        />
      </div>
    </div>
  );
}
