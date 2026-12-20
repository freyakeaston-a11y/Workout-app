import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { loadFeed } from "@/lib/feed";
import { signPhotos } from "@/lib/photos";
import { PageHeader } from "@/components/page-header";
import { Avatar } from "@/components/avatar";
import { ActivityCard } from "@/components/activity-card";
import { ProfileStats } from "@/components/profile-stats";
import { FollowButton, NotifyBell, RemoveFollowerButton, UnfollowButton } from "@/components/friend-buttons";
import { ShareControls } from "@/components/share-controls";
import { DEFAULT_PUBLIC, SHARE_KEYS } from "@/lib/privacy";

export const dynamic = "force-dynamic";

export default async function UserPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const { supabase, user } = await requireUser();
  const { data: p } = await supabase.from("profiles").select("*").eq("username", decodeURIComponent(username)).single();
  if (!p) notFound();
  if (p.id === user.id) redirect("/me");
  const [{ data: f }, { data: back }, { data: mine }] = await Promise.all([
    supabase.from("follows").select("*").eq("follower_id", user.id).eq("followee_id", p.id).maybeSingle(),
    supabase.from("follows").select("*").eq("follower_id", p.id).eq("followee_id", user.id).maybeSingle(),
    supabase.from("profiles").select("public_share").eq("id", user.id).single(),
  ]);
  const following = !!f;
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
              {SHARE_KEYS.every((k) => ((f?.share as string[] | null) ?? (p.public_share as string[] | null) ?? []).includes(k.key)) && (
                <Link href={`/me?as=${p.id}`} className="ml-auto text-[13px] font-semibold text-accent">See their day</Link>
              )}
            </>
          ) : (
            <FollowButton username={p.username} state="none" label={back ? "Follow back" : "Follow"} />
          )}
        </div>

        {back && (
          <div className="space-y-2">
            <ShareControls followerId={p.id} name={p.display_name.split(" ")[0]} share={(back.share as string[] | null) ?? null} publicShare={(mine?.public_share as string[] | null) ?? DEFAULT_PUBLIC} />
            <div className="flex justify-end"><RemoveFollowerButton followerId={p.id} /></div>
          </div>
        )}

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
            <p className="text-[14px] text-mute">You&apos;ll see whatever they choose to share.</p>
          </div>
        )}
      </div>
    </div>
  );
}
