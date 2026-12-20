"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { addDays, dayKeyOf, dayRange } from "@/lib/macros";
import { viewerClock } from "@/lib/time";

const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const weekdayOf = (day: string) => (new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7;
const KINDS = new Set(["workout", "run", "swim", "activity", "rest"]);

/** Plans something for one date (not every week). */
export async function addDatedPlan(day: string, kind: string, templateId: string | null, label: string) {
  if (!isDay(day) || !KINDS.has(kind)) return { error: "Bad plan" };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("schedule_items").insert({ user_id: user.id, weekday: weekdayOf(day), day, kind, template_id: templateId, label: label.trim().slice(0, 40) || null });
  if (error) return { error: error.message };
  revalidatePath("/schedule");
  revalidatePath("/me");
  revalidatePath("/plan");
  return { ok: true };
}

/**
 * Copies a week (Monday fromWeek) into another week (Monday toWeek): workouts and activities become plans for the
 * same weekday, meals are copied as planned meals at the same time. Days already gone are skipped.
 */
export async function copyWeek(fromWeek: string, toWeek: string) {
  if (!isDay(fromWeek) || !isDay(toWeek) || fromWeek === toWeek) return { error: "Pick another week" };
  const [{ supabase, user }, { offset, todayKey }] = await Promise.all([requireUser(), viewerClock()]);
  const from = dayRange(fromWeek, offset).start;
  const to = dayRange(addDays(fromWeek, 6), offset).end;
  const shiftMs = dayRange(toWeek, offset).start.getTime() - from.getTime();
  const [{ data: acts }, { data: plans }, { data: templates }] = await Promise.all([
    supabase.from("activities").select("type, title, notes, is_private, photo_path, performed_at, data").eq("user_id", user.id).in("type", ["workout", "run", "swim", "activity", "meal"]).gte("performed_at", from.toISOString()).lt("performed_at", to.toISOString()),
    supabase.from("schedule_items").select("kind, label, template_id, day").eq("user_id", user.id).gte("day", fromWeek).lte("day", addDays(fromWeek, 6)),
    supabase.from("workout_templates").select("id, name").eq("user_id", user.id),
  ]);
  const byName = new Map((templates ?? []).map((t) => [t.name.toLowerCase(), t.id]));
  const ids = new Set((templates ?? []).map((t) => t.id));
  const newPlans: Record<string, unknown>[] = [];
  const newMeals: Record<string, unknown>[] = [];
  for (const a of acts ?? []) {
    const at = new Date(new Date(a.performed_at).getTime() + shiftMs);
    const day = dayKeyOf(at, offset);
    if (day < todayKey) continue;
    if (a.type === "meal") {
      newMeals.push({ user_id: user.id, type: "meal", title: a.title, notes: a.notes, is_private: a.is_private, photo_path: a.photo_path, performed_at: at.toISOString(), data: a.data });
    } else {
      const d = a.data as Record<string, unknown>;
      const tid = typeof d.template_id === "string" && ids.has(d.template_id) ? d.template_id : (byName.get(a.title.toLowerCase()) ?? null);
      newPlans.push({ user_id: user.id, weekday: weekdayOf(day), day, kind: a.type === "workout" ? "workout" : a.type, template_id: a.type === "workout" ? tid : null, label: tid ? null : a.title.slice(0, 40) });
    }
  }
  for (const p of plans ?? []) {
    const day = addDays(toWeek, (new Date(p.day + "T12:00:00Z").getTime() - new Date(fromWeek + "T12:00:00Z").getTime()) / 86400000);
    if (day < todayKey) continue;
    newPlans.push({ user_id: user.id, weekday: weekdayOf(day), day, kind: p.kind, template_id: p.template_id, label: p.label });
  }
  if (newPlans.length) {
    const { error } = await supabase.from("schedule_items").insert(newPlans);
    if (error) return { error: error.message };
  }
  if (newMeals.length) {
    const { error } = await supabase.from("activities").insert(newMeals);
    if (error) return { error: error.message };
  }
  revalidatePath("/schedule");
  revalidatePath("/food");
  revalidatePath("/me");
  return { ok: true, plans: newPlans.length, meals: newMeals.length };
}
