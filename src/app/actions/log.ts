"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { enduranceLevelUps, workoutLevelUps } from "@/lib/levelups";
import { notifyFollowers } from "@/lib/notify";
import { ensureProfile } from "@/lib/profile";
import type { MealData, RunData, SwimData } from "@/lib/types";
import { dayKeyOf, maybePostDay } from "@/lib/macros";
import { viewerClock } from "@/lib/time";
import { INTENSITY, estimateKcal, intensityFromHr, kindOf, type ActivityData, type Intensity } from "@/lib/activities";

type Saved = { id: string; levelUps: string[]; weightUp?: boolean } | { error: string };

/** Turns database errors into something a person can act on, instead of Next's hidden production error. */
function friendly(err: unknown) {
  const m = (err as Error)?.message ?? String(err);
  if (/relation .* does not exist|schema cache|Could not find the table/i.test(m))
    return "The database isn't set up yet. In Supabase, open SQL Editor, paste supabase/migrations/0001_init.sql and click Run.";
  if (/Invalid API key|JWT|apikey/i.test(m)) return "The Supabase keys in Vercel look wrong. Check the publishable and secret keys.";
  if (/row-level security/i.test(m)) return "Saving was blocked by a permission rule. Try signing out and back in.";
  return `Couldn't save: ${m}`;
}

async function safe(fn: () => Promise<{ id: string; levelUps: string[]; weightUp?: boolean }>): Promise<Saved> {
  try {
    return await fn();
  } catch (err) {
    console.error(err);
    return { error: friendly(err) };
  }
}


type Common = { title: string; notes?: string; is_private: boolean; performed_at?: string; photo_path?: string | null };

async function myName(userId: string, supabase: Awaited<ReturnType<typeof requireUser>>["supabase"]) {
  const { data } = await supabase.from("profiles").select("display_name").eq("id", userId).single();
  return data?.display_name ?? "A friend";
}

async function insertActivity(type: string, common: Common, data: object) {
  const { supabase, user } = await requireUser();
  await ensureProfile(user.id, user.email, user.user_metadata ?? {});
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
  revalidatePath("/feed");
  return { id: ctx.id, levelUps: levelUps.map((l) => l.label), weightUp: levelUps.some((l) => l.kind === "heaviest_weight") };
}

async function saveWorkoutImpl(input: Common & {
  template_id?: string | null;
  duration_min?: number | null;
  device?: { started_at: string; kcal: number | null; avg_hr: number | null; source: string | null } | null;
  exercises: { exercise_id: string; name: string; feel?: "easy" | "doable" | "hard" | null; equipment?: "barbell" | "dumbbell" | null; sets: { reps: number; weight_kg: number }[] }[];
}) {
  const ctx = await insertActivity(
    "workout",
    { ...input, performed_at: input.device?.started_at ?? input.performed_at },
    {
      template_id: input.template_id ?? null,
      duration_min: input.duration_min ?? null,
      ...(input.device ? { kcal: input.device.kcal, avg_hr: input.device.avg_hr, device_source: input.device.source, device_started_at: input.device.started_at } : {}),
    },
  );
  const sets = input.exercises.flatMap((e) =>
    e.sets
      .filter((s) => s.reps > 0)
      .map((s, i) => ({
        activity_id: ctx.id,
        user_id: ctx.user.id,
        exercise_id: e.exercise_id,
        exercise_name: e.name,
        feel: e.feel && ["easy", "doable", "hard"].includes(e.feel) ? e.feel : null,
        equipment: e.equipment === "barbell" || e.equipment === "dumbbell" ? e.equipment : null,
        set_number: i + 1,
        reps: Math.round(s.reps),
        weight_kg: Math.max(0, s.weight_kg || 0),
      })),
  );
  if (sets.length) {
    const rows = sets.map((s) => ({ activity_id: s.activity_id, user_id: s.user_id, exercise_id: s.exercise_id, set_number: s.set_number, reps: s.reps, weight_kg: s.weight_kg, feel: s.feel, equipment: s.equipment }));
    let { error } = await ctx.supabase.from("workout_sets").insert(rows);
    // Before 0013 there's no equipment column: save the sets without it.
    if (error && /equipment/.test(error.message)) ({ error } = await ctx.supabase.from("workout_sets").insert(rows.map((r) => ({ ...r, equipment: undefined }))));
    if (error) throw new Error(error.message);
    // Remember barbell or dumbbell for next time.
    for (const e of input.exercises) if (e.equipment === "barbell" || e.equipment === "dumbbell") await ctx.supabase.from("exercises").update({ equipment: e.equipment }).eq("id", e.exercise_id).eq("user_id", ctx.user.id);
  }
  const ups = await workoutLevelUps(ctx.supabase, ctx.user.id, ctx.id, sets);
  revalidatePath("/log");
  return finish(ctx, input.is_private, `finished ${input.title}`, ups);
}

async function saveRunImpl(input: Common & RunData) {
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

async function saveSwimImpl(input: Common & SwimData) {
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

async function saveMealImpl(input: Common & MealData) {
  const n = (v: number) => Math.max(0, Math.round(v || 0));
  const data: MealData = {
    meal: input.meal,
    kcal: n(input.kcal),
    protein_g: n(input.protein_g),
    carbs_g: n(input.carbs_g),
    fat_g: n(input.fat_g),
    fibre_g: n(input.fibre_g ?? 0),
    estimated: !!input.estimated,
  };
  const ctx = await insertActivity("meal", input, data);
  const res = await finish(ctx, input.is_private, `posted ${data.meal}`, []);
  // Adding this meal may complete a day on target, which posts to the feed.
  const { offset } = await viewerClock();
  await maybePostDay(ctx.supabase, ctx.user.id, dayKeyOf(input.performed_at || new Date(), offset), offset).catch(console.error);
  revalidatePath("/food");
  return res;
}

export async function deleteActivity(id: string) {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("activities").select("photo_path").eq("id", id).eq("user_id", user.id).single();
  await supabase.from("activities").delete().eq("id", id).eq("user_id", user.id);
  if (data?.photo_path) {
    // A shared meal's copy can point at the same photo; keep it while any copy uses it.
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const { count } = await createAdminClient().from("activities").select("id", { count: "exact", head: true }).eq("photo_path", data.photo_path);
    if (!count) await supabase.storage.from("photos").remove([data.photo_path]);
  }
  revalidatePath("/feed");
  revalidatePath("/food");
}

export async function setActivityPrivate(id: string, isPrivate: boolean) {
  const { supabase, user } = await requireUser();
  await supabase.from("activities").update({ is_private: isPrivate }).eq("id", id).eq("user_id", user.id);
  revalidatePath("/feed");
  revalidatePath(`/activity/${id}`);
}

export async function saveWorkout(input: Parameters<typeof saveWorkoutImpl>[0]) {
  return safe(() => saveWorkoutImpl(input));
}
export async function saveRun(input: Parameters<typeof saveRunImpl>[0]) {
  return safe(() => saveRunImpl(input));
}
export async function saveSwim(input: Parameters<typeof saveSwimImpl>[0]) {
  return safe(() => saveSwimImpl(input));
}
export async function saveMeal(input: Parameters<typeof saveMealImpl>[0]) {
  return safe(() => saveMealImpl(input));
}

type EditInput = {
  title: string;
  notes: string;
  performed_at: string;
  meal?: { meal: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number; fibre_g?: number };
  run?: { distance_km: number; duration_s: number; route_note: string };
  swim?: { pool_length_m: number; lengths: number; duration_s: number };
  activity?: { minutes: number; intensity: string };
  sets?: { exercise_id: string; reps: number; weight_kg: number; feel: string | null }[];
};

/** Change a post afterwards: title, notes, date and time, and its numbers. */
export async function updateActivity(id: string, input: EditInput): Promise<{ ok: true } | { error: string }> {
  try {
    const { supabase, user } = await requireUser();
    const { data: a } = await supabase.from("activities").select("*").eq("id", id).eq("user_id", user.id).single();
    if (!a) return { error: "That post isn't yours to edit." };
    if (isNaN(Date.parse(input.performed_at))) return { error: "Pick a valid date and time." };
    const n = (v: number) => Math.max(0, Number(v) || 0);
    let data = a.data as Record<string, unknown>;
    if (a.type === "meal" && input.meal) {
      const slot = ["breakfast", "lunch", "dinner", "snack"].includes(input.meal.meal) ? input.meal.meal : data.meal;
      data = { ...data, meal: slot, kcal: Math.round(n(input.meal.kcal)), protein_g: Math.round(n(input.meal.protein_g)), carbs_g: Math.round(n(input.meal.carbs_g)), fat_g: Math.round(n(input.meal.fat_g)), fibre_g: Math.round(n(input.meal.fibre_g ?? 0)), estimated: false };
    }
    if (a.type === "run" && input.run) data = { ...data, distance_km: n(input.run.distance_km), duration_s: Math.round(n(input.run.duration_s)), route_note: input.run.route_note.trim().slice(0, 300) || undefined };
    if (a.type === "swim" && input.swim) data = { ...data, pool_length_m: Math.max(1, n(input.swim.pool_length_m)), lengths: Math.round(n(input.swim.lengths)), duration_s: Math.round(n(input.swim.duration_s)) };
    if (a.type === "activity" && input.activity) {
      const minutes = Math.max(1, Math.round(n(input.activity.minutes)));
      const intensity = (input.activity.intensity in INTENSITY ? input.activity.intensity : data.intensity) as Intensity;
      data = { ...data, minutes, intensity, ...(data.estimated ? { kcal: estimateKcal(String(data.kind), minutes, intensity), avg_hr: INTENSITY[intensity].hr } : {}) };
    }
    const { error } = await supabase
      .from("activities")
      .update({ title: input.title.trim().slice(0, 120) || a.title, notes: input.notes.trim().slice(0, 2000) || null, performed_at: new Date(input.performed_at).toISOString(), data })
      .eq("id", id)
      .eq("user_id", user.id);
    if (error) return { error: error.message };
    if (a.type === "workout" && input.sets) {
      const rows = input.sets
        .filter((s) => s.reps > 0)
        .map((s, i) => ({ activity_id: id, user_id: user.id, exercise_id: s.exercise_id, set_number: i + 1, reps: Math.round(s.reps), weight_kg: n(s.weight_kg), feel: s.feel && ["easy", "doable", "hard"].includes(s.feel) ? s.feel : null }));
      await supabase.from("workout_sets").delete().eq("activity_id", id).eq("user_id", user.id);
      if (rows.length) {
        const { error: e2 } = await supabase.from("workout_sets").insert(rows);
        if (e2) return { error: e2.message };
      }
    }
    if (a.type === "meal") {
      const { offset } = await viewerClock();
      await maybePostDay(supabase, user.id, dayKeyOf(input.performed_at, offset), offset).catch(() => null);
    }
    revalidatePath(`/activity/${id}`);
    revalidatePath("/feed");
    revalidatePath("/food");
    revalidatePath("/progress");
    return { ok: true };
  } catch (err) {
    return { error: friendly(err) };
  }
}

async function saveOtherActivityImpl(input: Common & {
  kind: string;
  minutes: number;
  intensity: Intensity;
  distance_km?: number | null;
  device?: { started_at: string; kcal: number | null; avg_hr: number | null; max_hr?: number | null; source: string | null } | null;
}) {
  const kind = kindOf(input.kind);
  const minutes = Math.max(1, Math.min(24 * 60, Math.round(input.minutes || 0)));
  const measuredHr = input.device?.avg_hr ?? null;
  const intensity: Intensity = measuredHr ? intensityFromHr(measuredHr) : INTENSITY[input.intensity] ? input.intensity : "moderate";
  const measured = !!input.device && (input.device.avg_hr != null || input.device.kcal != null);
  const data: ActivityData = {
    kind: kind.key,
    minutes,
    intensity,
    avg_hr: measuredHr ?? INTENSITY[intensity].hr,
    max_hr: input.device?.max_hr ?? null,
    kcal: input.device?.kcal ?? estimateKcal(kind.key, minutes, intensity),
    distance_km: input.distance_km && input.distance_km > 0 ? Math.round(input.distance_km * 100) / 100 : null,
    estimated: !measured,
    device_source: input.device?.source ?? null,
  };
  const ctx = await insertActivity("activity", { ...input, title: input.title || kind.label, performed_at: input.device?.started_at ?? input.performed_at }, data);
  return finish(ctx, input.is_private, `did ${minutes} min of ${kind.label.toLowerCase()}`, []);
}

export async function saveOtherActivity(input: Parameters<typeof saveOtherActivityImpl>[0]) {
  return safe(() => saveOtherActivityImpl(input));
}
