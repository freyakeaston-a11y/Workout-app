import { notFound, redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { loadFeed } from "@/lib/feed";
import { signPhotos } from "@/lib/photos";
import { PageHeader } from "@/components/page-header";
import { Avatar } from "@/components/avatar";
import { ActivityCard } from "@/components/activity-card";
import { ProfileStats } from "@/components/profile-stats";
import { FollowButton, NotifyBell, UnfollowButton } from "@/components/friend-buttons";

export const dynamic = "force-dynamic";

export default async function UserPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const { supabase, user } = await requireUser();
  const { data: p } = await supabase.from("profiles").select("*").eq("username", decodeURIComponent(username)).single();
  if (!p) notFound();
  if (p.id === user.id) redirect("/me");
  const { data: f } = await supabase.from("follows").select("*").eq("follower_id", user.id).eq("followee_id", p.id).maybeSingle();
  const following = f?.status === "accepted";
  const avatar = p.avatar_path ? (await signPhotos([p.avatar_path])).get(p.avatar_path) : null;
  const feed = following ? await loadFeed(supabase, { userId: p.id, limit: 30 }) : [];

  return (
    <div>
      <PageHeader title="" back="/friends" />
      <div className="space-y-5 px-4">
        <div className="flex items-center gap-4">
          <Avatar name={p.display_name} url={avatar} size={76} seed={p.id} />
          <div className="min-w-0 flex-1">
            <h1 className="font-display truncate text-[26px] leading-tight font-bold">{p.display_name}</h1>
            <p className="text-[14px] text-mute">@{p.username}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {following ? (
            <>
              <UnfollowButton followeeId={p.id} />
              <NotifyBell followeeId={p.id} on={!!f?.notify} />
              <span className="text-[13px] text-mute">{f?.notify ? "You'll be notified" : "Bell off"}</span>
            </>
          ) : (
            <FollowButton username={p.username} state={f ? "pending" : "none"} followeeId={f ? p.id : undefined} />
          )}
        </div>

        {following ? (
          <>
            <ProfileStats supabase={supabase} userId={p.id} />
            <div className="space-y-4">
              {feed.length === 0 && <p className="card p-5 text-center text-mute">No activity yet.</p>}
              {feed.map((item) => <ActivityCard key={item.id} item={item} me={user.id} />)}
            </div>
          </>
        ) : (
          <div className="card flex flex-col items-center gap-2 p-8 text-center">
            <Lock size={24} className="text-mute" />
            <p className="font-semibold">Follow {p.display_name.split(" ")[0]} to see their training</p>
            <p className="text-[14px] text-mute">They&apos;ll need to accept your request.</p>
          </div>
        )}
      </div>
    </div>
  );
}
