import Link from "next/link";
import { CalendarDays, ChevronRight, Settings } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { featureOn } from "@/lib/features";
import { loadPlanner, syncIfStale } from "@/lib/calendar";
import { addDay, eventDays, kindColor, localTime, mondayOfDay, type CalLink } from "@/lib/calendar-core";
import { SideMenu } from "@/components/side-menu";
import { FeatureOff } from "@/components/feature-off";
import { SlotRow, SyncButton } from "@/components/calendar-bits";

export const dynamic = "force-dynamic";

const dayLabel = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const FEELING = { good: "feeling good", normal: "doing OK", tired: "running low" } as const;

export default async function CalendarPage() {
  const [{ supabase, user }, { offset }] = await Promise.all([requireUser(), viewerClock()]);
  await syncIfStale(user.id, offset, 30);
  const [{ data: p }, { data: cfg }] = await Promise.all([
    supabase.from("profiles").select("features").eq("id", user.id).single(),
    supabase.from("calendar_config").select("links, settings, synced_at, error").eq("user_id", user.id).maybeSingle(),
  ]);
  const on = featureOn(p?.features, "calendar");
  const links = ((cfg?.links as CalLink[] | null) ?? []).filter((l) => l.url);
  const { events, slots, feeling, why, settings, today } = await loadPlanner(supabase, user.id, offset, cfg?.settings);
  const need = feeling === "good" ? settings.need_good : feeling === "tired" ? settings.need_tired : settings.need_normal;
  const monday = mondayOfDay(today);
  const days = Array.from({ length: settings.weeks_ahead * 7 }, (_, i) => addDay(monday, i)).filter((d) => d >= today);
  const synced = cfg?.synced_at ? new Date(new Date(cfg.synced_at).getTime() - offset * 60000).toISOString().slice(11, 16) : null;

  return (
    <div>
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-bg/85 px-4 pt-3 pb-3 backdrop-blur-xl">
        <SideMenu />
        <h1 className="font-display flex-1 text-[26px] font-bold">Calendar</h1>
        <Link href="/calendar/settings" aria-label="Calendar settings" className="flex h-10 w-10 items-center justify-center bg-raised"><Settings size={18} /></Link>
      </header>
      <div className="space-y-4 px-4 pb-8">
        {!on && <FeatureOff feature="calendar" text="Calendar is off, so nothing shows on Me and your Time to self calendar stays empty." />}
        {!links.length ? (
          <Link href="/calendar/settings" className="card flex items-center gap-3 p-4">
            <CalendarDays size={20} className="text-accent" />
            <span className="flex-1 text-[14px]"><span className="font-semibold">Link your Apple Calendar</span> to see your plans here and get Time to self slots.</span>
            <ChevronRight size={18} className="text-mute" />
          </Link>
        ) : (
          <div className="card space-y-2 p-4">
            <p className="text-[14px] leading-snug">
              You&apos;re <span className="font-semibold">{FEELING[feeling]}</span> ({why}), so this week and next aim for <span className="font-semibold">{need}</span> slots. Weeks that are filling up get Time to self straight away; open weeks only from {settings.open_lead_days} days ahead.
            </p>
            {cfg?.error && <p className="text-[12px] text-danger">{cfg.error}</p>}
            <SyncButton synced={synced} />
          </div>
        )}

        <ul className="space-y-1">
          {days.map((d, i) => {
            const evs = events.filter((e) => eventDays(e, offset).includes(d));
            const sl = slots.filter((s) => s.day === d);
            const isMonday = i === 0 || d === mondayOfDay(d);
            const near = d < addDay(today, 14);
            if (!evs.length && !sl.length && !near) return isMonday ? <li key={d} className="pt-3 text-[12px] font-semibold text-mute">Week of {dayLabel(d)}</li> : null;
            return (
              <li key={d}>
                {isMonday && i > 0 && <div className="pt-3 pb-1 text-[12px] font-semibold text-mute">Week of {dayLabel(d)}</div>}
                <div className="flex gap-3 py-1.5">
                  <div className={`w-[74px] shrink-0 pt-1 text-[12px] font-semibold ${d === today ? "text-accent" : "text-mute"}`}>{d === today ? "Today" : dayLabel(d)}</div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {evs.map((e, j) => (
                      <div key={j} className="flex items-center gap-2 text-[14px]">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: kindColor(e.kind) }} />
                        <span className="min-w-0 flex-1 truncate">{e.title || "Busy"}</span>
                        <span className="tabular shrink-0 text-[12px] text-mute">{e.all_day ? "all day" : `${localTime(e.start_at, offset)}–${localTime(e.end_at, offset)}`}</span>
                      </div>
                    ))}
                    {sl.map((s) => (
                      <SlotRow key={s.start} start={s.start} label="Time to self" time={`${localTime(s.start, offset)}–${localTime(s.end, offset)}`} urgent={s.urgent} kept={s.kept} why={s.why} />
                    ))}
                    {!evs.length && !sl.length && <div className="pt-1 text-[13px] text-mute/60">Free</div>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
