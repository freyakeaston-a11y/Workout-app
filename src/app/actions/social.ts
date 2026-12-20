"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { notify } from "@/lib/notify";
import { REACTIONS } from "@/lib/types";

async function ownerOf(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], activityId: string) {
  const { data } = await supabase.from("activities").select("user_id, title").eq("id", activityId).single();
  return data;
}

export async function toggleReaction(activityId: string, emoji: string) {
  if (!(REACTIONS as readonly string[]).includes(emoji)) return;
  const { supabase, user } = await requireUser();
  const { data: existing } = await supabase
    .from("reactions")
    .select("emoji")
    .eq("activity_id", activityId)
    .eq("user_id", user.id)
    .eq("emoji", emoji)
    .maybeSingle();
  if (existing) {
    await supabase.from("reactions").delete().eq("activity_id", activityId).eq("user_id", user.id).eq("emoji", emoji);
  } else {
    const { error } = await supabase.from("reactions").insert({ activity_id: activityId, user_id: user.id, emoji });
    if (!error) {
      const act = await ownerOf(supabase, activityId);
      const { data: me } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
      if (act) {
        await notify({
          userIds: [act.user_id],
          actorId: user.id,
          activityId,
          kind: "reaction",
          body: `${me?.display_name ?? "Someone"} reacted ${emoji} to ${act.title}`,
          url: `/activity/${activityId}`,
        });
      }
    }
  }
  revalidatePath("/feed");
  revalidatePath(`/activity/${activityId}`);
}

export async function addComment(activityId: string, body: string) {
  const text = body.trim().slice(0, 1000);
  if (!text) return;
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("comments").insert({ activity_id: activityId, user_id: user.id, body: text });
  if (error) throw new Error(error.message);
  const act = await ownerOf(supabase, activityId);
  const { data: me } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
  if (act) {
    // Tell the owner and everyone else who commented.
    const { data: others } = await supabase.from("comments").select("user_id").eq("activity_id", activityId);
    const ids = [...new Set([act.user_id, ...(others ?? []).map((o) => o.user_id)])];
    await notify({
      userIds: ids,
      actorId: user.id,
      activityId,
      kind: "comment",
      body: `${me?.display_name ?? "Someone"} commented on ${act.title}: "${text.slice(0, 80)}"`,
      url: `/activity/${activityId}`,
    });
  }
  revalidatePath(`/activity/${activityId}`);
  revalidatePath("/feed");
}

export async function deleteComment(id: string, activityId: string) {
  const { supabase } = await requireUser();
  await supabase.from("comments").delete().eq("id", id);
  revalidatePath(`/activity/${activityId}`);
}

export async function sendFollowRequest(username: string) {
  const { supabase, user } = await requireUser();
  const { data: target } = await supabase.from("profiles").select("id, display_name").eq("username", username.toLowerCase().replace(/^@/, "")).single();
  if (!target) return { error: "No one with that username" };
  if (target.id === user.id) return { error: "That's you" };
  const { error } = await supabase.from("follows").insert({ follower_id: user.id, followee_id: target.id, status: "accepted" });
  if (error && !error.message.includes("duplicate")) return { error: error.message };
  const { data: me } = await supabase.from("profiles").select("display_name, username").eq("id", user.id).single();
  if (!error) await notify({ userIds: [target.id], actorId: user.id, kind: "follow_request", body: `${me?.display_name ?? "Someone"} started following you. Choose what they see on their profile.`, url: me ? `/u/${me.username}` : "/friends" });
  revalidatePath("/friends");
  revalidatePath("/feed");
  return { ok: true };
}

export async function respondToRequest(followerId: string, accept: boolean) {
  const { supabase, user } = await requireUser();
  if (accept) {
    await supabase.from("follows").update({ status: "accepted" }).eq("follower_id", followerId).eq("followee_id", user.id);
    const { data: me } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
    await notify({ userIds: [followerId], actorId: user.id, kind: "follow_accepted", body: `${me?.display_name ?? "Someone"} accepted your request`, url: "/" });
  } else {
    await supabase.from("follows").delete().eq("follower_id", followerId).eq("followee_id", user.id);
  }
  revalidatePath("/friends");
  revalidatePath("/feed");
}

export async function unfollow(followeeId: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("follows").delete().eq("follower_id", user.id).eq("followee_id", followeeId);
  revalidatePath("/friends");
  revalidatePath("/feed");
}

export async function removeFollower(followerId: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("follows").delete().eq("follower_id", followerId).eq("followee_id", user.id);
  revalidatePath("/friends");
}

export async function setNotify(followeeId: string, on: boolean) {
  const { supabase, user } = await requireUser();
  await supabase.from("follows").update({ notify: on }).eq("follower_id", user.id).eq("followee_id", followeeId);
  revalidatePath("/friends");
  revalidatePath(`/u`);
}

export async function markNotificationsRead() {
  const { supabase, user } = await requireUser();
  await supabase.from("notifications").update({ read: true }).eq("user_id", user.id).eq("read", false);
  revalidatePath("/", "layout");
}

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  const { supabase, user } = await requireUser();
  await supabase.from("push_subscriptions").upsert({ endpoint: sub.endpoint, user_id: user.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth });
}

export async function updateProfile(input: { display_name: string; username: string; avatar_path?: string | null }) {
  const { supabase, user } = await requireUser();
  const username = input.username.toLowerCase().trim();
  if (!/^[a-z0-9_.]{3,24}$/.test(username)) return { error: "Username: 3–24 letters, numbers, _ or ." };
  const patch: Record<string, unknown> = { display_name: input.display_name.trim().slice(0, 40) || username, username };
  if (input.avatar_path !== undefined && (input.avatar_path === null || input.avatar_path.startsWith(`${user.id}/`))) patch.avatar_path = input.avatar_path;
  const { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
  if (error) return { error: error.message.includes("duplicate") ? "That username is taken" : error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

const VALID_SHARE = new Set(["workouts", "activities", "meals", "sleep", "scores", "plans"]);
const cleanShare = (keys: string[]) => [...new Set(keys.filter((k) => VALID_SHARE.has(k)))];

/** Choose what one follower sees. null = your public set. */
export async function setFollowerShare(followerId: string, keys: string[] | null) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("follows").update({ share: keys === null ? null : cleanShare(keys) }).eq("follower_id", followerId).eq("followee_id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/friends");
  revalidatePath("/u", "layout");
  return { ok: true };
}

export async function savePrivacy(input: { public_share: string[]; auto_post: Record<string, boolean> }) {
  const { supabase, user } = await requireUser();
  const auto: Record<string, boolean> = {};
  for (const k of ["workout", "activity", "meal", "macros", "week"]) auto[k] = input.auto_post[k] !== false;
  const { error } = await supabase.from("profiles").update({ public_share: cleanShare(input.public_share), auto_post: auto }).eq("id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
