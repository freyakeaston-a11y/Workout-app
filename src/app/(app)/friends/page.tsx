import Link from "next/link";
import { Search } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { Avatar } from "@/components/avatar";
import { FollowButton, NotifyBell, RequestButtons, RemoveFollowerButton } from "@/components/friend-buttons";
import { InviteCard } from "@/components/invite-card";
import { signPhotos } from "@/lib/photos";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function FriendsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { supabase, user } = await requireUser();
  const { data: follows } = await supabase.from("follows").select("*").or(`follower_id.eq.${user.id},followee_id.eq.${user.id}`);
  // People often type a friend's email: match on the part before the @ (usernames start as that).
  const term = (q?.trim().replace(/^@/, "").split("@")[0] ?? "").replace(/[%,()*\\]/g, "");
  const { data: results, error: searchError } = term
    ? await supabase.from("profiles").select("id, username, display_name, avatar_path").or(`username.ilike.%${term}%,display_name.ilike.%${term}%`).neq("id", user.id).limit(15)
    : { data: [] };

  const ids = new Set<string>();
  (follows ?? []).forEach((f) => { ids.add(f.follower_id); ids.add(f.followee_id); });
  ids.delete(user.id);
  const { data: profs } = ids.size ? await supabase.from("profiles").select("id, username, display_name, avatar_path").in("id", [...ids]) : { data: [] };
  const me = (await supabase.from("profiles").select("username").eq("id", user.id).single()).data;
  const all = [...(profs ?? []), ...(results ?? [])] as Profile[];
  const byId = new Map(all.map((p) => [p.id, p]));
  const avatars = await signPhotos(all.map((p) => p.avatar_path));

  const incoming = (follows ?? []).filter((f) => f.followee_id === user.id && f.status === "pending");
  const following = (follows ?? []).filter((f) => f.follower_id === user.id && f.status === "accepted");
  const sent = (follows ?? []).filter((f) => f.follower_id === user.id && f.status === "pending");
  const followers = (follows ?? []).filter((f) => f.followee_id === user.id && f.status === "accepted");
  const stateOf = (id: string) => {
    const f = (follows ?? []).find((x) => x.follower_id === user.id && x.followee_id === id);
    return f ? (f.status as "pending" | "accepted") : "none";
  };

  const Row = ({ id, children }: { id: string; children: React.ReactNode }) => {
    const p = byId.get(id);
    if (!p) return null;
    return (
      <li className="flex items-center gap-3 py-2.5">
        <Link href={`/u/${p.username}`} className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar name={p.display_name} url={p.avatar_path ? avatars.get(p.avatar_path) : null} seed={p.id} size={44} />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{p.display_name}</span>
            <span className="block truncate text-[13px] text-mute">@{p.username}</span>
          </span>
        </Link>
        {children}
      </li>
    );
  };

  return (
    <div>
      <PageHeader title="Friends" />
      <div className="space-y-5 px-4">
        <form className="relative">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-mute" />
          <input name="q" defaultValue={q} className="field pl-11" placeholder="Find people by name or @username" autoCapitalize="none" />
        </form>

        {term && (
          <section className="card px-4 py-2">
            {searchError ? <p className="py-3 text-[15px] text-red-400">Search failed: {searchError.message}</p> : (results ?? []).length === 0 ? <p className="py-3 text-[15px] text-mute">No one found. Try their username or name, or invite them below.</p> : (
              <ul className="divide-y divide-line">
                {(results ?? []).map((p) => <Row key={p.id} id={p.id}><FollowButton username={p.username} state={stateOf(p.id)} /></Row>)}
              </ul>
            )}
          </section>
        )}

        {incoming.length > 0 && (
          <section>
            <h2 className="mb-1 text-[13px] font-semibold text-mute">Requests</h2>
            <ul className="card divide-y divide-line px-4">
              {incoming.map((f) => <Row key={f.follower_id} id={f.follower_id}><RequestButtons followerId={f.follower_id} /></Row>)}
            </ul>
          </section>
        )}

        <section>
          <h2 className="mb-1 text-[13px] font-semibold text-mute">Following · tap the bell to get notified</h2>
          {following.length === 0 ? <p className="card p-4 text-[15px] text-mute">You&apos;re not following anyone yet.</p> : (
            <ul className="card divide-y divide-line px-4">
              {following.map((f) => <Row key={f.followee_id} id={f.followee_id}><NotifyBell followeeId={f.followee_id} on={f.notify} /></Row>)}
            </ul>
          )}
        </section>

        {sent.length > 0 && (
          <section>
            <h2 className="mb-1 text-[13px] font-semibold text-mute">Waiting for them to accept</h2>
            <ul className="card divide-y divide-line px-4">
              {sent.map((f) => <Row key={f.followee_id} id={f.followee_id}><FollowButton username={byId.get(f.followee_id)?.username ?? ""} state="pending" followeeId={f.followee_id} /></Row>)}
            </ul>
          </section>
        )}

        {followers.length > 0 && (
          <section>
            <h2 className="mb-1 text-[13px] font-semibold text-mute">Followers · they see everything you don&apos;t mark private</h2>
            <ul className="card divide-y divide-line px-4">
              {followers.map((f) => (
                <Row key={f.follower_id} id={f.follower_id}>
                  {stateOf(f.follower_id) === "none" && <FollowButton username={byId.get(f.follower_id)?.username ?? ""} state="none" label="Follow back" />}
                  <RemoveFollowerButton followerId={f.follower_id} />
                </Row>
              ))}
            </ul>
          </section>
        )}

        <InviteCard username={me?.username ?? ""} />
      </div>
    </div>
  );
}
