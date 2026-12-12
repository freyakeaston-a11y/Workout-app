import { requireUser } from "@/lib/supabase/server";
import { loadFeed } from "@/lib/feed";
import { signPhotos } from "@/lib/photos";
import { isConnected } from "@/lib/athletedata";
import { createAdminClient } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/page-header";
import { ActivityCard } from "@/components/activity-card";
import { ProfileStats } from "@/components/profile-stats";
import { ProfileEditor } from "@/components/profile-editor";
import { HealthPanel } from "@/components/health-panel";
import { PushToggle } from "@/components/push-toggle";
import { SignOut } from "@/components/sign-out";
import { viewerClock } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function MePage({ searchParams }: { searchParams: Promise<{ health?: string; msg?: string }> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireUser();
  const { todayKey } = await viewerClock();
  const { data: p } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  const [feed, { data: days }, connected, { data: integ }] = await Promise.all([
    loadFeed(supabase, { userId: user.id, limit: 20 }),
    supabase.from("daily_health").select("*").eq("user_id", user.id).order("day", { ascending: false }).limit(7),
    isConnected(user.id).catch(() => false),
    createAdminClient().from("integrations").select("last_synced_at").eq("user_id", user.id).eq("provider", "athletedata").maybeSingle(),
  ]);
  const avatar = p?.avatar_path ? (await signPhotos([p.avatar_path])).get(p.avatar_path) ?? null : null;

  return (
    <div>
      <PageHeader title="Me" right={<SignOut />} />
      <div className="space-y-6 px-4">
        <ProfileEditor name={p?.display_name ?? ""} username={p?.username ?? ""} avatarUrl={avatar} seed={user.id} />
        <ProfileStats supabase={supabase} userId={user.id} />

        <HealthPanel
          connected={connected}
          lastSynced={integ?.last_synced_at ?? null}
          days={days ?? []}
          todayKey={todayKey}
          flash={sp.health === "connected" ? "Connected to athletedata." : sp.health === "error" ? `Couldn't connect: ${sp.msg ?? "unknown error"}` : null}
        />

        <section className="space-y-2">
          <h2 className="font-display text-[18px] font-bold">Notifications</h2>
          <PushToggle vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
          <a href="/reset-password" className="block pt-2 text-[14px] font-semibold text-mute">Change password</a>
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-[18px] font-bold">Your posts</h2>
          {feed.length === 0 && <p className="card p-5 text-center text-mute">Nothing logged yet.</p>}
          {feed.map((item) => <ActivityCard key={item.id} item={item} me={user.id} />)}
        </section>
      </div>
    </div>
  );
}
