"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { ISSUES_LIST as ISSUES } from "@/lib/issues";
import { cleanFeelings, cleanInputs } from "@/lib/daily";

const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

function refresh() {
  revalidatePath("/me");
  revalidatePath("/me/day");
  revalidatePath("/summary");
  revalidatePath("/stats");
  revalidatePath("/scores");
  revalidatePath("/schedule");
  revalidatePath("/hub/water");
  revalidatePath("/hub/activity");
  revalidatePath("/battle");
}

async function patchDay(day: string, patch: Record<string, unknown>) {
  if (!isDay(day)) return { error: "Bad date" };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("day_logs").upsert({ user_id: user.id, day, ...patch, updated_at: new Date().toISOString() });
  if (error) return { error: error.message };
  refresh();
  return { ok: true };
}

export async function addWater(ml: number, at?: string) {
  const amount = Math.round(ml);
  if (!(amount > 0 && amount <= 5000)) return { error: "Pick a glass size" };
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from("water_logs").insert({ user_id: user.id, ml: amount, at: at ?? new Date().toISOString() }).select("id").single();
  if (error) return { error: error.message };
  refresh();
  return { ok: true, id: data.id as string };
}

export async function removeWater(id: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("water_logs").delete().eq("id", id).eq("user_id", user.id);
  refresh();
}

export async function setFun(day: string, fun: number | null) {
  return patchDay(day, { fun: fun && fun >= 1 && fun <= 5 ? Math.round(fun) : null });
}

/** Steps typed in (Oura's count wins). null clears. */
export async function setManualSteps(day: string, steps: number | null) {
  const r = await patchDay(day, { steps: steps == null || !(steps >= 0) ? null : Math.min(200000, Math.round(steps)) });
  return "error" in r && r.error && /steps/.test(r.error) ? { error: "Run 0011_daily_inputs.sql in Supabase to turn these on." } : r;
}

/** Sets one daily input or one feeling rating (null clears it), keeping the others. */
export async function setDailyValue(day: string, group: "daily_in" | "feelings", key: string, value: boolean | number | null) {
  if (!isDay(day)) return { error: "Bad date" };
  const { supabase, user } = await requireUser();
  const { data: cur, error: readErr } = await supabase.from("day_logs").select(group).eq("user_id", user.id).eq("day", day).maybeSingle();
  if (readErr && /daily_in|feelings/.test(readErr.message)) return { error: "Run 0011_daily_inputs.sql in Supabase to turn these on." };
  const next: Record<string, unknown> = { ...(((cur as Record<string, unknown> | null)?.[group] as Record<string, unknown>) ?? {}) };
  if (value == null) delete next[key];
  else next[key] = value;
  const clean = group === "daily_in" ? cleanInputs(next) : cleanFeelings(next);
  return patchDay(day, { [group]: clean });
}

export async function setIssues(day: string, issues: string[], note: string, paused: boolean) {
  const keys = new Set(ISSUES.map((i) => i.key as string));
  return patchDay(day, { issues: [...new Set(issues.filter((i) => keys.has(i)))], issue_note: note.trim().slice(0, 300) || null, paused });
}

export async function saveHydration(goal: number, glasses: number[]) {
  const { supabase, user } = await requireUser();
  const g = Math.round(goal);
  const sizes = [...new Set(glasses.map(Math.round).filter((x) => x > 0 && x <= 2000))].sort((a, b) => a - b).slice(0, 4);
  if (!(g >= 250 && g <= 8000)) return { error: "Goal should be between 250 ml and 8 L" };
  if (!sizes.length) return { error: "Add at least one glass size" };
  const { error } = await supabase.from("profiles").update({ water_goal_ml: g, glass_sizes: sizes }).eq("id", user.id);
  if (error) return { error: error.message };
  refresh();
  return { ok: true };
}
