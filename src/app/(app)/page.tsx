import Link from "next/link";
import { Bell, Footprints, Moon, UserPlus } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { circle, loadFeed } from "@/lib/feed";
import { signPhotos } from "@/lib/photos";
import { ActivityCard, TYPE_STYLE } from "@/components/activity-card";
import { Avatar } from "@/components/avatar";
import { hoursMinutes } from "@/lib/format";
import { viewerClock } from "@/lib/time";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const { supabase, user } = await requireUser();
  const [{ ids }, { startOfDay, weekday: today, todayKey }, feed] = await Promise.all([
    circle(supabase, user.id),
    viewerClock(),
    loadFeed(supabase, { limit: 30 }),
  ]);

  const [{ data: profs }, { data: todays }, { data: plans }, { data: unread }, { data: health }] = await Promise.all([
    supabase.from("profiles").select("id, username, display_name, avatar_path").in("id", ids),
    supabase.from("activities").select("user_id, type, title").in("user_id", ids).gte("performed_at", startOfDay.toISOString()),
    supabase.from("schedule_items").select("user_id, kind, label, workout_templates(name)").in("user_id", ids).eq("weekday", today).or(`day.is.null,day.eq.${todayKey}`),
    supabase.from("notifications").select("id").eq("user_id", user.id).eq("read", false).limit(20),
    supabase.from("daily_health").select("*").eq("user_id", user.id).order("day", { ascending: false }).limit(2),
  ]);

  const people = ((profs ?? []) as Profile[]).sort((a, b) => (a.id === user.id ? -1 : b.id === user.id ? 1 : a.display_name.localeCompare(b.display_name)));
  const avatars = await signPhotos(people.map((p) => p.avatar_path));
  const latest = health?.[0];
  const todayHealth = health?.find((h) => h.day === todayKey);

  return (
    <div>
      <header className="sticky top-0 z-30 flex items-center justify-between bg-bg/85 px-4 pt-3 pb-3 backdrop-blur-xl">
        <span className="font-display text-[28px] font-bold tracking-tight">
          Pulse<span className="text-accent">.</span>
        </span>
        <Link href="/notifications" aria-label="Notifications" className="relative flex h-11 w-11 items-center justify-center rounded-full bg-raised">
          <Bell size={20} />
          {!!unread?.length && (
            <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-ink">
              {unread.length >= 20 ? "20+" : unread.length}
            </span>
          )}
        </Link>
      </header>

      {/* Today: what everyone you follow is doing */}
      <section className="pb-2">
        <h2 className="px-4 pb-2 text-[13px] font-semibold text-mute">Today</h2>
        <div className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-2">
          {people.map((p) => {
            const did = (todays ?? []).filter((a) => a.user_id === p.id);
            const planned = (plans ?? []).filter((s) => s.user_id === p.id);
            const done = did.filter((a) => ["workout", "run", "swim", "activity"].includes(a.type));
            const ring = done.length ? TYPE_STYLE[done[0]!.type as keyof typeof TYPE_STYLE].color : "var(--color-line)";
            const planText = planned
              .map((s) => (s.kind === "rest" ? "Rest day" : ((s.workout_templates as unknown as { name: string } | null)?.name ?? s.label ?? s.kind)))
              .join(", ");
            const status = done.length ? done.map((a) => a.title).join(" · ") : planText ? `Planned: ${planText}` : did.length ? "Logged food" : "Nothing yet";
            return (
              <Link key={p.id} href={p.id === user.id ? "/me" : `/u/${p.username}`} className="flex w-[84px] shrink-0 flex-col items-center gap-1.5 text-center">
                <span className="rounded-full p-[3px]" style={{ background: done.length ? ring : "transparent", boxShadow: done.length ? undefined : `inset 0 0 0 2px ${ring}` }}>
                  <span className="block rounded-full bg-bg p-[2px]">
                    <Avatar name={p.display_name} url={p.avatar_path ? avatars.get(p.avatar_path) : null} size={58} seed={p.id} />
                  </span>
                </span>
                <span className="w-full truncate text-[12px] font-semibold">{p.id === user.id ? "You" : p.display_name.split(" ")[0]}</span>
                <span className={`line-clamp-2 w-full text-[11px] leading-tight ${done.length ? "text-ink/80" : "text-mute"}`}>{status}</span>
              </Link>
            );
          })}
          <Link href="/friends" className="flex w-[84px] shrink-0 flex-col items-center gap-1.5 text-center">
            <span className="flex h-[68px] w-[68px] items-center justify-center rounded-full border border-dashed border-line text-mute">
              <UserPlus size={22} />
            </span>
            <span className="text-[12px] font-semibold text-mute">Add friend</span>
          </Link>
        </div>
      </section>

      {latest && (
        <Link href="/health" className="mx-4 mb-4 grid grid-cols-2 gap-3">
          <div className="card flex items-center gap-3 p-4">
            <Moon size={20} className="text-swim" />
            <div>
              <div className="text-[11px] text-mute">Last sleep</div>
              <div className="font-display tabular text-[18px] font-semibold">
                {latest.sleep_minutes ? hoursMinutes(latest.sleep_minutes) : "–"}
                {latest.sleep_score ? <span className="ml-1.5 text-[13px] text-mute">{latest.sleep_score}</span> : null}
              </div>
            </div>
          </div>
          <div className="card flex items-center gap-3 p-4">
            <Footprints size={20} className="text-run" />
            <div>
              <div className="text-[11px] text-mute">Steps today</div>
              <div className="font-display tabular text-[18px] font-semibold">{todayHealth?.steps?.toLocaleString() ?? "–"}</div>
            </div>
          </div>
        </Link>
      )}

      <section className="space-y-4 px-4">
        {feed.length === 0 ? (
          <div className="card p-6 text-center">
            <p className="font-display text-[20px] font-bold">Your feed is empty</p>
            <p className="mt-1 text-[15px] text-mute">Log your first workout, or add friends to see what they&apos;re doing.</p>
            <div className="mt-5 flex justify-center gap-2">
              <Link href="/log" className="btn btn-primary">Log something</Link>
              <Link href="/friends" className="btn btn-ghost">Add friends</Link>
            </div>
          </div>
        ) : (
          feed.map((item) => <ActivityCard key={item.id} item={item} me={user.id} />)
        )}
      </section>
    </div>
  );
}
