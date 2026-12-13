import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Friend = { id: string; display_name: string; username: string };

/** Everyone with an accepted follow either way. */
export async function friendsOf(supabase: SupabaseClient, me: string): Promise<Friend[]> {
  const { data: follows } = await supabase.from("follows").select("follower_id, followee_id").eq("status", "accepted").or(`follower_id.eq.${me},followee_id.eq.${me}`);
  const ids = [...new Set((follows ?? []).map((f) => (f.follower_id === me ? f.followee_id : f.follower_id)))];
  if (!ids.length) return [];
  const { data } = await supabase.from("profiles").select("id, display_name, username").in("id", ids).order("display_name");
  return (data ?? []) as Friend[];
}

export async function areFriends(supabase: SupabaseClient, me: string, other: string) {
  const { data } = await supabase
    .from("follows")
    .select("follower_id")
    .eq("status", "accepted")
    .or(`and(follower_id.eq.${me},followee_id.eq.${other}),and(follower_id.eq.${other},followee_id.eq.${me})`)
    .limit(1);
  return !!data?.length;
}
