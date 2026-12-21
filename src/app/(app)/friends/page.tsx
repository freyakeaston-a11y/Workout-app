import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { Avatar } from "@/components/avatar";
import { FollowButton } from "@/components/friend-buttons";
import { InviteCard } from "@/components/invite-card";
import { signPhotos } from "@/lib/photos";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function FriendsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [{ q }, { supabase, user }] = await Promise.all([searchParams, requireUser()]);
  // People often type a friend's email: match on the part before the @ (usernames start as that).
  const term = (q?.trim().replace(/^@/, "").split("@")[0] ?? "").replace(/[%,()*\\]/g, "");
  // The follow list, the search and your own profile load together.
  const [{ data: follows }, { data: results, error: searchError }, { data: me }] = await Promise.all([
    supabase.from("follows").select("*").or(`follower_id.eq.${user.id},followee_id.eq.${user.id}`),
    term
      ? supabase.from("profiles").select("id, username, display_name, avatar_path").or(`username.ilike.%${term}%,display_name.ilike.%${term}%`).neq("id", user.id).limit(15)
      : Promise.resolve({ data: [] as Profile[], error: null }),
    supabase.from("profiles").select("username").eq("id", user.id).single(),
  ]);

  const ids = new Set<string>();
  (follows ?? []).forEach((f) => { ids.add(f.follower_id); ids.add(f.followee_id); });
  ids.delete(user.id);
  const { data: profs } = ids.size ? await supabase.from("profiles").select("id, username, display_name, avatar_path").in("id", [...ids]) : { data: [] };
  const all = [...(profs ?? []), ...(results ?? [])] as Profile[];
  const byId = new Map(all.map((p) => [p.id, p]));
  const avatars = await signPhotos(all.map((p) => p.avatar_path));

  const iFollow = new Set((follows ?? []).filter((f) => f.follower_id === user.id).map((f) => f.followee_id));
  const followsMe = new Set((follows ?? []).filter((f) => f.followee_id === user.id).map((f) => f.follower_id));
  const people = [...ids].map((id) => byId.get(id)).filter((p): p is Profile => !!p).sort((a, b) => a.display_name.localeCompare(b.display_name));
  const stateOf = (id: string) => (iFollow.has(id) ? "accepted" : "none") as "accepted" | "none";
  const labelOf = (id: string) => (iFollow.has(id) && followsMe.has(id) ? "Friends" : iFollow.has(id) ? "You follow" : "Follows you");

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
            {searchError ? <p className="py-3 text-[15px] text-danger">Search failed: {searchError.message}</p> : (results ?? []).length === 0 ? <p className="py-3 text-[15px] text-mute">No one found. Try their username or name, or invite them below.</p> : (
              <ul className="divide-y divide-line">
                {(results ?? []).map((p) => <Row key={p.id} id={p.id}><FollowButton username={p.username} state={stateOf(p.id)} /></Row>)}
              </ul>
            )}
          </section>
        )}

        <section>
          <h2 className="mb-1 text-[13px] font-semibold text-mute">Your people · tap someone to choose what they see</h2>
          {people.length === 0 ? <p className="card p-4 text-[15px] text-mute">No one yet. Search above or send an invite.</p> : (
            <ul className="card divide-y divide-line px-4">
              {people.map((p) => (
                <Row key={p.id} id={p.id}>
                  <span className={`rounded-md px-2 py-1 text-[11px] font-semibold ${labelOf(p.id) === "Friends" ? "bg-accent/15 text-accent" : "bg-raised text-mute"}`}>{labelOf(p.id)}</span>
                  <ChevronRight size={18} className="text-mute" />
                </Row>
              ))}
            </ul>
          )}
        </section>

        <InviteCard username={me?.username ?? ""} />
      </div>
    </div>
  );
}
