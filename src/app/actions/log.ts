"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { enduranceLevelUps, workoutLevelUps } from "@/lib/levelups";
import { notifyFollowers } from "@/lib/notify";
import type { MealData, RunData, SwimData } from "@/lib/types";

type Common = { title: string; notes?: string; is_private: boolean; performed_at?: string; photo_path?: string | null };

async function myName(userId: string, supabase: Awaited<ReturnType<typeof requireUser>>["supabase"]) {
  const { data } = await supabase.from("profiles").select("display_name").eq("id", userId).single();
  return data?.display_name ?? "A friend";
}

async function insertActivity(type: string, common: Common, data: object) {
  const { supabase, user } = await requireUser();
  const photo = common.photo_path && common.photo_path.startsWith(`${user.id}/`) ? common.photo_path : null;
  const { data: row, error } = await supabase
    .from("activities")
    .insert({
      user_id: user.id,
      type,
      title: common.title.trim().slice(0, 120) || type,
      notes: common.notes?.trim().slice(0, 2000) || null,
      is_private: common.is_private,
      performed_at: common.performed_at || new Date().toISOString(),
      photo_path: photo,
      data,
    })
    .select("id")
    .single();
  if (error || !row) throw new Error(error?.message ?? "Could not save");
  return { supabase, user, id: row.id as string };
}

async function finish(
  ctx: Awaited<ReturnType<typeof insertActivity>>,
  isPrivate: boolean,
  summary: string,
  levelUps: { kind: string; label: string; value: number; previous: number | null }[],
) {
  if (levelUps.length) {
    await ctx.supabase.from("level_ups").insert(levelUps.map((l) => ({ ...l, activity_id: ctx.id, user_id: ctx.user.id })));
  }
  if (!isPrivate) {
    const name = await myName(ctx.user.id, ctx.supabase);
    const extra = levelUps.length ? ` and levelled up: ${levelUps[0]!.label}` : "";
    await notifyFollowers(ctx.user.id, name, ctx.id, `${summary}${extra}`);
  }
  revalidatePath("/");
  return { id: ctx.id, levelUps: levelUps.map((l) => l.label) };
}

export async function saveWorkout(input: Common & {
  template_id?: string | null;
  duration_min?: number;
  exercises: { exercise_id: string; name: string; sets: { reps: number; weight_kg: number }[] }[];
}) {
  const ctx = await insertActivity("workout", input, { template_id: input.template_id ?? null, duration_min: input.duration_min ?? null });
  const sets = input.exercises.flatMap((e) =>
    e.sets
      .filter((s) => s.reps > 0)
      .map((s, i) => ({
        activity_id: ctx.id,
        user_id: ctx.user.id,
        exercise_id: e.exercise_id,
        exercise_name: e.name,
        set_number: i + 1,
        reps: Math.round(s.reps),
        weight_kg: Math.max(0, s.weight_kg || 0),
      })),
  );
  if (sets.length) {
    const { error } = await ctx.supabase.from("workout_sets").insert(sets.map((s) => ({ activity_id: s.activity_id, user_id: s.user_id, exercise_id: s.exercise_id, set_number: s.set_number, reps: s.reps, weight_kg: s.weight_kg })));
    if (error) throw new Error(error.message);
  }
  const ups = await workoutLevelUps(ctx.supabase, ctx.user.id, ctx.id, sets);
  revalidatePath("/log");
  return finish(ctx, input.is_private, `finished ${input.title}`, ups);
}

export async function saveRun(input: Common & RunData) {
  const data: RunData = {
    distance_km: Math.max(0, input.distance_km),
    duration_s: Math.max(0, Math.round(input.duration_s)),
    splits_s: input.splits_s.filter((s) => s > 0).map(Math.round),
    route_note: input.route_note?.trim().slice(0, 300) || undefined,
  };
  const ctx = await insertActivity("run", input, data);
  const ups = await enduranceLevelUps(ctx.supabase, ctx.user.id, ctx.id, "run", data.distance_km, data.duration_s);
  return finish(ctx, input.is_private, `ran ${data.distance_km.toFixed(2)} km`, ups);
}

export async function saveSwim(input: Common & SwimData) {
  const data: SwimData = {
    duration_s: Math.max(0, Math.round(input.duration_s)),
    pool_length_m: Math.max(1, input.pool_length_m),
    lengths: Math.max(0, Math.round(input.lengths)),
  };
  const ctx = await insertActivity("swim", input, data);
  const km = (data.pool_length_m * data.lengths) / 1000;
  const ups = await enduranceLevelUps(ctx.supabase, ctx.user.id, ctx.id, "swim", km, data.duration_s);
  return finish(ctx, input.is_private, `swam ${Math.round(km * 1000)} m`, ups);
}

export async function saveMeal(input: Common & MealData) {
  const n = (v: number) => Math.max(0, Math.round(v || 0));
  const data: MealData = {
    meal: input.meal,
    kcal: n(input.kcal),
    protein_g: n(input.protein_g),
    carbs_g: n(input.carbs_g),
    fat_g: n(input.fat_g),
    estimated: !!input.estimated,
  };
  const ctx = await insertActivity("meal", input, data);
  return finish(ctx, input.is_private, `posted ${data.meal}`, []);
}

export async function deleteActivity(id: string) {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("activities").select("photo_path").eq("id", id).eq("user_id", user.id).single();
  await supabase.from("activities").delete().eq("id", id).eq("user_id", user.id);
  if (data?.photo_path) await supabase.storage.from("photos").remove([data.photo_path]);
  revalidatePath("/");
}

export async function setActivityPrivate(id: string, isPrivate: boolean) {
  const { supabase, user } = await requireUser();
  await supabase.from("activities").update({ is_private: isPrivate }).eq("id", id).eq("user_id", user.id);
  revalidatePath("/");
  revalidatePath(`/activity/${id}`);
}
