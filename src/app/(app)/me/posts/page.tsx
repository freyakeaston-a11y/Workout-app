import { requireUser } from "@/lib/supabase/server";
import { loadFeed } from "@/lib/feed";
import { PageHeader } from "@/components/page-header";
import { ActivityCard } from "@/components/activity-card";
import { ProfileStats } from "@/components/profile-stats";

export const dynamic = "force-dynamic";

export default async function MyPostsPage() {
  const { supabase, user } = await requireUser();
  const feed = await loadFeed(supabase, { userId: user.id, limit: 40 });
  return (
    <div>
      <PageHeader title="My posts" back="/me/settings" />
      <div className="space-y-4 px-4 pb-8">
        <ProfileStats supabase={supabase} userId={user.id} showHealth={false} />
        {feed.length === 0 && <p className="card p-5 text-center text-mute">Nothing logged yet.</p>}
        {feed.map((item) => <ActivityCard key={item.id} item={item} me={user.id} />)}
      </div>
    </div>
  );
}
