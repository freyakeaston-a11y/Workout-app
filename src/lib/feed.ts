import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { signPhotos } from "@/lib/photos";
import type { Activity, FeedItem, Profile } from "@/lib/types";

/** Activities the viewer may see (row level security does the filtering), with everything a card needs. */
export async function loadFeed(
  supabase: SupabaseClient,
  opts: { userId?: string; activityId?: string; since?: string; limit?: number } = {},
): Promise<FeedItem[]> {
  let q = supabase
    .from("activities")
    .select("*")
    .lte("performed_at", new Date(Date.now() + 5 * 60000).toISOString()) // planned meals appear once their time comes
    .order("performed_at", { ascending: false })
    .limit(opts.limit ?? 40);
  if (opts.userId) q = q.eq("user_id", opts.userId);
  if (opts.activityId) q = q.eq("id", opts.activityId);
  if (opts.since) q = q.gte("performed_at", opts.since);
  const { data: acts } = await q;
  const activities = (acts ?? []) as Activity[];
  if (!activities.length) return [];
  const ids = activities.map((a) => a.id);

  const [sets, levelUps, reactions, comments] = await Promise.all([
    supabase.from("workout_sets").select("activity_id, exercise_id, set_number, reps, weight_kg, exercises(name)").in("activity_id", ids),
    supabase.from("level_ups").select("*").in("activity_id", ids),
    supabase.from("reactions").select("activity_id, user_id, emoji").in("activity_id", ids),
    supabase.from("comments").select("id, activity_id, user_id, body, created_at").in("activity_id", ids).order("created_at"),
  ]);

  const userIds = new Set(activities.map((a) => a.user_id));
  (comments.data ?? []).forEach((c) => userIds.add(c.user_id));
  const { data: profs } = await supabase.from("profiles").select("id, username, display_name, avatar_path").in("id", [...userIds]);
  const profiles = new Map((profs ?? []).map((p) => [p.id, p as Profile]));
  const urls = await signPhotos([...activities.map((a) => a.photo_path), ...(profs ?? []).map((p) => p.avatar_path)]);

  return activities.map((a) => {
    const profile = profiles.get(a.user_id) ?? { id: a.user_id, username: "unknown", display_name: "Someone", avatar_path: null };
    return {
      ...a,
      profile,
      photo_url: a.photo_path ? (urls.get(a.photo_path) ?? null) : null,
      avatar_url: profile.avatar_path ? (urls.get(profile.avatar_path) ?? null) : null,
      sets: (sets.data ?? [])
        .filter((s) => s.activity_id === a.id)
        .map((s) => ({
          exercise_id: s.exercise_id,
          set_number: s.set_number,
          reps: s.reps,
          weight_kg: Number(s.weight_kg),
          exercise_name: (s.exercises as unknown as { name: string } | null)?.name ?? "Exercise",
        }))
        .sort((x, y) => x.set_number - y.set_number),
      level_ups: (levelUps.data ?? []).filter((l) => l.activity_id === a.id),
      reactions: (reactions.data ?? []).filter((r) => r.activity_id === a.id),
      comments: (comments.data ?? [])
        .filter((c) => c.activity_id === a.id)
        .map((c) => ({ ...c, author: profiles.get(c.user_id)?.display_name ?? "Someone" })),
    };
  });
}

/** Ids of people the viewer follows (accepted), plus the viewer. */
export async function circle(supabase: SupabaseClient, me: string) {
  const { data } = await supabase.from("follows").select("followee_id, notify").eq("follower_id", me).eq("status", "accepted");
  return { ids: [me, ...(data ?? []).map((r) => r.followee_id)], follows: data ?? [] };
}
