"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/profile";

export async function createTemplate(name: string): Promise<{ id: string } | { error: string }> {
  const { supabase, user } = await requireUser();
  await ensureProfile(user.id, user.email, user.user_metadata ?? {}).catch(() => {});
  const { data, error } = await supabase
    .from("workout_templates")
    .insert({ user_id: user.id, name: name.trim().slice(0, 40) || "Workout" })
    .select("id")
    .single();
  if (error) {
    console.error(error);
    return { error: /does not exist|schema cache|Could not find the table/i.test(error.message) ? "The database isn't set up yet: run the SQL file in Supabase." : `Couldn't create it: ${error.message}` };
  }
  revalidatePath("/log");
  return { id: data.id as string };
}

export async function renameTemplate(id: string, name: string, color: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("workout_templates").update({ name: name.trim().slice(0, 40), color }).eq("id", id).eq("user_id", user.id);
  revalidatePath("/log");
  revalidatePath(`/log/templates/${id}`);
}

export async function deleteTemplate(id: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("workout_templates").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/log");
}

/** Finds or creates the user's exercise by name, so history and goals follow the exercise across templates. */
async function exerciseId(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], userId: string, name: string) {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 60);
  const { data: found } = await supabase.from("exercises").select("id").eq("user_id", userId).ilike("name", clean).maybeSingle();
  if (found) return found.id as string;
  const { data, error } = await supabase.from("exercises").insert({ user_id: userId, name: clean }).select("id").single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function addTemplateExercise(templateId: string, name: string, sets: number, reps: number, weight: number | null) {
  const { supabase, user } = await requireUser();
  if (!name.trim()) return;
  const exId = await exerciseId(supabase, user.id, name);
  const { count } = await supabase.from("template_exercises").select("id", { count: "exact", head: true }).eq("template_id", templateId);
  await supabase.from("template_exercises").insert({
    template_id: templateId,
    exercise_id: exId,
    position: count ?? 0,
    target_sets: Math.max(1, Math.round(sets) || 3),
    target_reps: Math.max(1, Math.round(reps) || 10),
    target_weight_kg: weight,
  });
  revalidatePath(`/log/templates/${templateId}`);
}

export async function updateTemplateExercise(id: string, templateId: string, sets: number, reps: number, weight: number | null) {
  const { supabase } = await requireUser();
  await supabase.from("template_exercises").update({ target_sets: sets, target_reps: reps, target_weight_kg: weight, target_text: null }).eq("id", id);
  revalidatePath(`/log/templates/${templateId}`);
}

export async function moveTemplateExercise(templateId: string, orderedIds: string[]) {
  const { supabase } = await requireUser();
  await Promise.all(orderedIds.map((id, position) => supabase.from("template_exercises").update({ position }).eq("id", id).eq("template_id", templateId)));
  revalidatePath(`/log/templates/${templateId}`);
}

export async function removeTemplateExercise(id: string, templateId: string) {
  const { supabase } = await requireUser();
  await supabase.from("template_exercises").delete().eq("id", id);
  revalidatePath(`/log/templates/${templateId}`);
}

export async function ensureExercise(name: string) {
  const { supabase, user } = await requireUser();
  return exerciseId(supabase, user.id, name);
}

export async function setExerciseGoal(id: string, goal: { weight_kg: number | null; reps: number | null; note: string }) {
  const { supabase, user } = await requireUser();
  await supabase
    .from("exercises")
    .update({ goal_weight_kg: goal.weight_kg, goal_reps: goal.reps, goal_note: goal.note.trim().slice(0, 200) || null })
    .eq("id", id)
    .eq("user_id", user.id);
  revalidatePath(`/exercise/${id}`);
  revalidatePath("/log", "layout");
}

export async function addScheduleItem(weekday: number, kind: string, templateId: string | null, label: string) {
  const { supabase, user } = await requireUser();
  if (weekday < 0 || weekday > 6) return;
  await supabase.from("schedule_items").insert({ user_id: user.id, weekday, kind, template_id: templateId, label: label.trim().slice(0, 40) || null });
  revalidatePath("/schedule");
  revalidatePath("/feed");
}

export async function removeScheduleItem(id: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("schedule_items").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/schedule");
  revalidatePath("/feed");
}

export async function saveHealthManual(day: string, input: { sleep_minutes: number | null; sleep_score: number | null; bedtime: string | null; steps: number | null }) {
  const { supabase, user } = await requireUser();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  await supabase.from("daily_health").upsert({ user_id: user.id, day, ...input, source: "manual", updated_at: new Date().toISOString() });
  revalidatePath("/health");
  revalidatePath("/me");
  revalidatePath("/feed");
}

export async function setMuscleGroup(id: string, group: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("exercises").update({ muscle_group: group }).eq("id", id).eq("user_id", user.id);
  revalidatePath(`/exercise/${id}`);
  revalidatePath("/progress");
}

/** Archived workouts disappear from the Log tab and pickers; exercise history is untouched. */
export async function archiveTemplate(id: string, archived: boolean) {
  const { supabase, user } = await requireUser();
  await supabase.from("workout_templates").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id).eq("user_id", user.id);
  revalidatePath("/log");
  revalidatePath("/me/saved");
  revalidatePath(`/log/templates/${id}`);
}
