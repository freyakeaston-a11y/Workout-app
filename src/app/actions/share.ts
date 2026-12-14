"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notify";

/** Sends one of your workouts to a friend. They get a notification and can add a copy to their own workouts. */
export async function shareTemplate(templateId: string, toUserId: string) {
  const { supabase, user } = await requireUser();
  const { data: t } = await supabase.from("workout_templates").select("id, name").eq("id", templateId).eq("user_id", user.id).single();
  if (!t) return { error: "That workout isn't yours to share." };
  const { data: link } = await supabase
    .from("follows")
    .select("follower_id")
    .eq("status", "accepted")
    .or(`and(follower_id.eq.${user.id},followee_id.eq.${toUserId}),and(follower_id.eq.${toUserId},followee_id.eq.${user.id})`)
    .limit(1);
  if (!link?.length) return { error: "You can only share with friends." };
  const { data: share, error } = await supabase.from("template_shares").insert({ template_id: t.id, from_user: user.id, to_user: toUserId }).select("id").single();
  if (error || !share) return { error: error?.message ?? "Couldn't share it." };
  const { data: me } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
  await notify({
    userIds: [toUserId],
    actorId: user.id,
    kind: "share",
    body: `${me?.display_name ?? "A friend"} shared their "${t.name}" workout with you`,
    url: `/shared/${share.id}`,
    link: true,
  });
  return { ok: true };
}

/** Copies a workout someone shared with you into your own workouts (exercises, sets and reps; your own weights). */
export async function copySharedTemplate(shareId: string): Promise<{ id: string } | { error: string }> {
  const { supabase, user } = await requireUser();
  const admin = createAdminClient();
  // Sent to you, or a share link (no recipient) that anyone signed in can use.
  const { data: share } = await admin.from("template_shares").select("*").eq("id", shareId).maybeSingle();
  if (!share || (share.to_user && share.to_user !== user.id)) return { error: "That share isn't for you." };
  if (share.from_user === user.id) return { error: "That's your own workout." };
  if (share.to_user && share.copied_template_id) return { id: share.copied_template_id };
  const [{ data: t }, { data: rows }] = await Promise.all([
    admin.from("workout_templates").select("name, color").eq("id", share.template_id).single(),
    admin.from("template_exercises").select("position, target_sets, target_reps, exercises(name)").eq("template_id", share.template_id).order("position"),
  ]);
  if (!t) return { error: "That workout was deleted." };
  const { data: mine, error } = await supabase.from("workout_templates").insert({ user_id: user.id, name: t.name, color: t.color }).select("id").single();
  if (error || !mine) return { error: error?.message ?? "Couldn't add it." };
  for (const r of rows ?? []) {
    const name = (r.exercises as unknown as { name: string } | null)?.name;
    if (!name) continue;
    const { data: found } = await supabase.from("exercises").select("id").eq("user_id", user.id).ilike("name", name).maybeSingle();
    const exId = found?.id ?? (await supabase.from("exercises").insert({ user_id: user.id, name }).select("id").single()).data?.id;
    if (!exId) continue;
    await supabase.from("template_exercises").insert({ template_id: mine.id, exercise_id: exId, position: r.position, target_sets: r.target_sets, target_reps: r.target_reps, target_weight_kg: null });
  }
  if (share.to_user) await admin.from("template_shares").update({ copied_template_id: mine.id }).eq("id", shareId);
  revalidatePath("/log");
  revalidatePath("/me");
  return { id: mine.id };
}

/** A link to one of your workouts that anyone signed in to the app can open and copy. */
export async function createShareLink(templateId: string): Promise<{ path: string } | { error: string }> {
  const { supabase, user } = await requireUser();
  const { data: t } = await supabase.from("workout_templates").select("id").eq("id", templateId).eq("user_id", user.id).single();
  if (!t) return { error: "That workout isn't yours to share." };
  const { data: existing } = await supabase.from("template_shares").select("id").eq("template_id", t.id).eq("from_user", user.id).is("to_user", null).limit(1);
  if (existing?.length) return { path: `/shared/${existing[0]!.id}` };
  const { data, error } = await supabase.from("template_shares").insert({ template_id: t.id, from_user: user.id, to_user: null }).select("id").single();
  if (error || !data) return { error: error?.message ?? "Couldn't make a link." };
  return { path: `/shared/${data.id}` };
}
