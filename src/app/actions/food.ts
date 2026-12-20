"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { dayRange, maybePostDay, MAIN_MEALS } from "@/lib/macros";
import type { Macros, MealSlot } from "@/lib/types";

const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
/** Until 0007_fibre.sql is run the fibre columns don't exist: retry without them instead of failing. */
const missingFibre = (e: { message: string } | null) => !!e && /fibre/.test(e.message);
const noFibre = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.includes("fibre"))) as T;

const n = (v: unknown) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Math.max(0, Math.round(Number(v))));

function refresh() {
  revalidatePath("/food");
  revalidatePath("/me");
  revalidatePath("/feed");
}

export async function saveTargets(t: { kcal: unknown; protein_g: unknown; carbs_g: unknown; fat_g: unknown; fibre_g?: unknown }) {
  const { supabase, user } = await requireUser();
  const patch = { target_kcal: n(t.kcal), target_protein_g: n(t.protein_g), target_carbs_g: n(t.carbs_g), target_fat_g: n(t.fat_g), target_fibre_g: n(t.fibre_g) };
  let { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
  if (missingFibre(error)) {
    ({ error } = await supabase.from("profiles").update(noFibre(patch)).eq("id", user.id));
    refresh();
    return error ? { error: error.message } : { ok: true, note: "Saved, except fibre: run 0007_fibre.sql in Supabase to turn on fibre targets." };
  }
  refresh();
  return error ? { error: error.message } : { ok: true };
}

async function upsertDay(day: string, patch: Record<string, unknown>) {
  const { supabase, user } = await requireUser();
  const { data: cur } = await supabase.from("day_logs").select("*").eq("user_id", user.id).eq("day", day).maybeSingle();
  const row = { skipped: [], ...(cur ?? {}), ...patch, user_id: user.id, day, updated_at: new Date().toISOString() };
  let { error } = await supabase.from("day_logs").upsert(row);
  if (missingFibre(error)) ({ error } = await supabase.from("day_logs").upsert(noFibre(row)));
  if (error) return { error: error.message };
  const { offset } = await viewerClock();
  await maybePostDay(supabase, user.id, day, offset);
  refresh();
  return { ok: true };
}

export async function setSkipped(day: string, slot: string, skipped: boolean) {
  if (!isDay(day) || !(MAIN_MEALS as readonly string[]).includes(slot)) return { error: "Bad request" };
  const { supabase, user } = await requireUser();
  const { data: cur } = await supabase.from("day_logs").select("skipped").eq("user_id", user.id).eq("day", day).maybeSingle();
  const list = new Set<string>((cur?.skipped as string[]) ?? []);
  if (skipped) list.add(slot);
  else list.delete(slot);
  return upsertDay(day, { skipped: [...list] });
}

/** Correct the day's totals by hand. Pass null to go back to adding up the meals. */
export async function saveDayTotals(day: string, totals: Partial<Record<keyof Macros, unknown>> | null) {
  if (!isDay(day)) return { error: "Bad request" };
  return upsertDay(day, {
    kcal: totals ? n(totals.kcal) : null,
    protein_g: totals ? n(totals.protein_g) : null,
    carbs_g: totals ? n(totals.carbs_g) : null,
    fat_g: totals ? n(totals.fat_g) : null,
    fibre_g: totals ? n(totals.fibre_g) : null,
  });
}

export async function saveSavedMeal(meal: { id?: string; name: string; kcal: unknown; protein_g: unknown; carbs_g: unknown; fat_g: unknown; fibre_g?: unknown; ingredients?: string[] }) {
  const { supabase, user } = await requireUser();
  const row: Record<string, unknown> = { user_id: user.id, name: meal.name.trim().slice(0, 80) || "Meal", kcal: n(meal.kcal) ?? 0, protein_g: n(meal.protein_g) ?? 0, carbs_g: n(meal.carbs_g) ?? 0, fat_g: n(meal.fat_g) ?? 0, fibre_g: n(meal.fibre_g) ?? 0 };
  if (meal.ingredients) row.ingredients = [...new Set(meal.ingredients.map((x) => x.trim().slice(0, 120)).filter(Boolean))].slice(0, 40);
  const write = (r: Record<string, unknown>) => (meal.id ? supabase.from("saved_meals").update(r).eq("id", meal.id).eq("user_id", user.id) : supabase.from("saved_meals").insert(r));
  let { error } = await write(row);
  // Before 0010 is run there's no ingredients column: save the rest.
  if (error && /ingredients/.test(error.message)) {
    delete row.ingredients;
    ({ error } = await write(row));
  }
  if (missingFibre(error)) ({ error } = await write(noFibre(row)));
  refresh();
  return error ? { error: error.message } : { ok: true };
}

export async function deleteSavedMeal(id: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("saved_meals").delete().eq("id", id).eq("user_id", user.id);
  refresh();
}

/** Drops a saved meal into a day. It counts toward your macros; it stays off the feed unless you share it. */
export async function logSavedMeal(day: string, savedMealId: string, slot: MealSlot, share = false) {
  if (!isDay(day)) return { error: "Bad request" };
  const { supabase, user } = await requireUser();
  const { data: m } = await supabase.from("saved_meals").select("*").eq("id", savedMealId).eq("user_id", user.id).single();
  if (!m) return { error: "That saved meal is gone." };
  const { offset, todayKey } = await viewerClock();
  const hour = { breakfast: 8, lunch: 13, dinner: 19, snack: 16 }[slot];
  const when = day === todayKey ? new Date() : new Date(dayRange(day, offset).start.getTime() + hour * 3600000);
  const { error } = await supabase.from("activities").insert({
    user_id: user.id,
    type: "meal",
    title: m.name,
    is_private: !share,
    performed_at: when.toISOString(),
    data: { meal: slot, kcal: m.kcal, protein_g: m.protein_g, carbs_g: m.carbs_g, fat_g: m.fat_g, fibre_g: Number(m.fibre_g) || 0, estimated: false, saved_meal_id: m.id },
  });
  if (error) return { error: error.message };
  await maybePostDay(supabase, user.id, day, offset);
  refresh();
  return { ok: true };
}

export async function removeMeal(id: string, day: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("activities").delete().eq("id", id).eq("user_id", user.id).eq("type", "meal");
  const { offset } = await viewerClock();
  if (isDay(day)) await maybePostDay(supabase, user.id, day, offset);
  refresh();
}

/**
 * Shares a meal you logged: the same meal (same slot, time and macros) is added to each friend's day,
 * and to their saved meals so they can reuse it. Their copy stays off the feed.
 */
export async function shareMeal(activityId: string, friendIds: string[]): Promise<{ ok: true; count: number } | { error: string }> {
  const { supabase, user } = await requireUser();
  const { data: meal } = await supabase.from("activities").select("*").eq("id", activityId).eq("user_id", user.id).eq("type", "meal").single();
  if (!meal) return { error: "That meal isn't yours to share." };
  const { areFriends } = await import("@/lib/friends");
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { notify } = await import("@/lib/notify");
  const { dayKeyOf } = await import("@/lib/macros");
  const admin = createAdminClient();
  const d = meal.data as Record<string, unknown>;
  const { data: me } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
  let count = 0;
  for (const fid of [...new Set(friendIds)].slice(0, 20)) {
    if (fid === user.id || !(await areFriends(supabase, user.id, fid))) continue;
    const { data: copy } = await admin
      .from("activities")
      .insert({
        user_id: fid,
        type: "meal",
        title: meal.title,
        notes: meal.notes,
        is_private: true,
        photo_path: meal.photo_path,
        performed_at: meal.performed_at,
        data: { ...d, shared_from: user.id, shared_activity_id: meal.id },
      })
      .select("id")
      .single();
    if (!copy) continue;
    const { data: existing } = await admin.from("saved_meals").select("id").eq("user_id", fid).ilike("name", meal.title).limit(1);
    if (!existing?.length) {
      const row = { user_id: fid, name: meal.title, kcal: Number(d.kcal) || 0, protein_g: Number(d.protein_g) || 0, carbs_g: Number(d.carbs_g) || 0, fat_g: Number(d.fat_g) || 0, fibre_g: Number(d.fibre_g) || 0 };
      const { error } = await admin.from("saved_meals").insert(row);
      if (missingFibre(error)) await admin.from("saved_meals").insert(noFibre(row));
    }
    const { data: fp } = await admin.from("profiles").select("tz_offset").eq("id", fid).single();
    await maybePostDay(admin, fid, dayKeyOf(meal.performed_at, fp?.tz_offset ?? 0), fp?.tz_offset ?? 0).catch(() => null);
    await notify({
      userIds: [fid],
      actorId: user.id,
      kind: "meal_share",
      body: `${me?.display_name ?? "A friend"} added ${meal.title} to your ${String(d.meal ?? "meals")}`,
      url: `/food?day=${dayKeyOf(meal.performed_at, fp?.tz_offset ?? 0)}`,
      link: true,
    }).catch(() => null);
    count++;
  }
  revalidatePath(`/activity/${activityId}`);
  return count ? { ok: true, count } : { error: "Couldn't share it. You can only share with friends." };
}

export async function archiveSavedMeal(id: string, archived: boolean) {
  const { supabase, user } = await requireUser();
  await supabase.from("saved_meals").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id).eq("user_id", user.id);
  revalidatePath("/me/saved");
  revalidatePath("/food");
  revalidatePath("/log/meal");
}
