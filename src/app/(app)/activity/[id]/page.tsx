import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { loadFeed } from "@/lib/feed";
import { ActivityCard } from "@/components/activity-card";
import { PageHeader } from "@/components/page-header";
import { Comments } from "@/components/comments";
import { OwnerMenu } from "@/components/owner-menu";

export const dynamic = "force-dynamic";

export default async function ActivityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  const [item] = await loadFeed(supabase, { activityId: id, limit: 1 });
  if (!item) notFound();
  return (
    <div>
      <PageHeader title={item.title} back="/" right={item.user_id === user.id ? <OwnerMenu id={item.id} isPrivate={item.is_private} /> : null} />
      <div className="space-y-4 px-4">
        <ActivityCard item={item} me={user.id} full />
        <Comments activityId={item.id} me={user.id} owner={item.user_id} comments={item.comments} />
      </div>
    </div>
  );
}
