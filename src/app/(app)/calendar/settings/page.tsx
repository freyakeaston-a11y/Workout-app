import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { appUrl } from "@/lib/athletedata";
import { calSettings, type CalLink } from "@/lib/calendar-core";
import { PageHeader } from "@/components/page-header";
import { LinksForm, SubscribeCard, SyncButton, ThresholdsForm } from "@/components/calendar-bits";

export const dynamic = "force-dynamic";

export default async function CalendarSettingsPage() {
  const [{ supabase, user }, { offset }] = await Promise.all([requireUser(), viewerClock()]);
  let { data: cfg } = await supabase.from("calendar_config").select("*").eq("user_id", user.id).maybeSingle();
  if (!cfg) {
    await supabase.from("calendar_config").upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
    cfg = (await supabase.from("calendar_config").select("*").eq("user_id", user.id).maybeSingle()).data;
  }
  const links = ((cfg?.links as CalLink[] | null) ?? []).filter((l) => l.url);
  const synced = cfg?.synced_at ? new Date(new Date(cfg.synced_at).getTime() - offset * 60000).toISOString().slice(11, 16) : null;
  const feed = cfg?.token ? `${appUrl()}/api/calendar/${cfg.token}.ics` : null;
  return (
    <div>
      <PageHeader title="Calendar settings" back="/calendar" />
      <div className="space-y-8 px-4 pb-8">
        <section className="space-y-2.5">
          <h2 className="font-display text-[18px] font-bold">1. Link your calendars</h2>
          <ol className="list-decimal space-y-1 pl-5 text-[13px] text-mute">
            <li>On your iPhone, open Calendar and tap <span className="text-ink">Calendars</span> at the bottom.</li>
            <li>Tap the <span className="text-ink">ⓘ</span> next to a calendar, turn on <span className="text-ink">Public Calendar</span>, then tap <span className="text-ink">Share Link…</span> and <span className="text-ink">Copy</span>.</li>
            <li>Paste it below. Add one for each calendar you want read (social, travel…).</li>
          </ol>
          <p className="text-[12px] text-mute">The link is long and random, and only you can see it here. Pulse only reads it. Work stays out: add work blocks to your own calendar with &quot;work&quot; in the name.</p>
          <LinksForm initial={links} />
          {links.length > 0 && <SyncButton synced={synced} />}
          {cfg?.error && <p className="text-[12px] text-danger">{cfg.error}</p>}
        </section>

        {feed && (
          <section className="space-y-2.5">
            <h2 className="font-display text-[18px] font-bold">2. See Time to self in Apple Calendar</h2>
            <p className="text-[13px] text-mute">Tap the button on your iPhone and choose Subscribe. Slots show as &quot;Time to self – suggested&quot; or &quot;– urgent&quot; and update by themselves (Apple checks about once an hour).</p>
            <SubscribeCard url={feed} />
          </section>
        )}

        <section className="space-y-2.5">
          <h2 className="font-display text-[18px] font-bold">3. How slots are chosen</h2>
          <ul className="list-disc space-y-1 pl-5 text-[13px] text-mute">
            <li>How you feel comes from your latest readiness and your energy check-ins over the last 3 days. Feeling under this week counts as tired; a holiday week counts as good.</li>
            <li>This week and next get the number for how you feel now. Later weeks use the normal number, plus extra in far weeks so there&apos;s space.</li>
            <li>A busy week (lots of social or travel) gets one more slot, and its best slots are marked urgent. Being tired marks them urgent too.</li>
            <li>When you feel good, suggested slots in the next few days drop off. Slots you keep always stay, and ones you dismiss never come back.</li>
            <li>Slots go in free time in your windows, never on travel days, ideally the day after something social.</li>
          </ul>
          <ThresholdsForm settings={calSettings(cfg?.settings)} />
        </section>
      </div>
    </div>
  );
}
