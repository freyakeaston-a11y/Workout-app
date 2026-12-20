"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { FEATURES, WARNING_KINDS } from "@/lib/features";
import { ISSUES_LIST } from "@/lib/issues";

const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const clean = (xs: string[], max = 30) => [...new Set(xs.map((x) => x.trim().slice(0, 40)).filter(Boolean))].slice(0, max);

function refresh() {
  revalidatePath("/me");
  revalidatePath("/stats");
  revalidatePath("/me/day");
  revalidatePath("/goals");
  revalidatePath("/reminders");
  revalidatePath("/me/settings");
}

export async function setFeature(key: string, on: boolean) {
  if (!FEATURES.some((f) => f.key === key)) return { error: "Unknown feature" };
  const { supabase, user } = await requireUser();
  const { data: p } = await supabase.from("profiles").select("features").eq("id", user.id).single();
  const features = { ...((p?.features as Record<string, boolean>) ?? {}), [key]: on };
  const { error } = await supabase.from("profiles").update({ features }).eq("id", user.id);
  refresh();
  return error ? { error: error.message } : { ok: true };
}

export async function saveOptions(inputs: string[], outputs: string[]) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("profiles").update({ input_options: clean(inputs), output_options: clean(outputs) }).eq("id", user.id);
  refresh();
  return error ? { error: error.message } : { ok: true };
}

export async function setWarningOff(kind: string, off: boolean) {
  if (!WARNING_KINDS.some((w) => w.key === kind)) return;
  const { supabase, user } = await requireUser();
  const { data: p } = await supabase.from("profiles").select("warnings_off").eq("id", user.id).single();
  const cur = new Set<string>((p?.warnings_off as string[]) ?? []);
  if (off) cur.add(kind);
  else cur.delete(kind);
  await supabase.from("profiles").update({ warnings_off: [...cur] }).eq("id", user.id);
  refresh();
}

/** Daily check-in. Anything left out stays empty: it is never stored as zero. */
export async function saveCheckin(day: string, c: { fun: number | null; energy: number | null; anxiety: number | null; inputs: string[]; outputs: string[] }) {
  if (!isDay(day)) return { error: "Bad date" };
  const r = (v: number | null) => (v && v >= 1 && v <= 5 ? Math.round(v) : null);
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("day_logs").upsert({
    user_id: user.id,
    day,
    fun: r(c.fun),
    energy: r(c.energy),
    anxiety: r(c.anxiety),
    inputs: clean(c.inputs),
    outputs: clean(c.outputs),
    checked_in_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  refresh();
  return error ? { error: error.message } : { ok: true };
}

export async function setWeekMode(weekStart: string, mode: string | null, extra: { reasons?: string[]; pause?: boolean; cycle_day?: number | null } = {}) {
  if (!isDay(weekStart)) return { error: "Bad week" };
  const { supabase, user } = await requireUser();
  if (!mode) {
    await supabase.from("week_modes").delete().eq("user_id", user.id).eq("week_start", weekStart);
  } else {
    if (!["staffed", "holiday", "under"].includes(mode)) return { error: "Bad mode" };
    const keys = new Set(ISSUES_LIST.map((i) => i.key as string));
    const { error } = await supabase.from("week_modes").upsert({
      user_id: user.id,
      week_start: weekStart,
      mode,
      reasons: (extra.reasons ?? []).filter((x) => keys.has(x)),
      pause_tracking: mode === "under" && !!extra.pause,
      cycle_day: extra.cycle_day && extra.cycle_day >= 1 && extra.cycle_day <= 60 ? Math.round(extra.cycle_day) : null,
      updated_at: new Date().toISOString(),
    });
    if (error) return { error: error.message };
  }
  refresh();
  revalidatePath("/schedule");
  revalidatePath("/scores");
  return { ok: true };
}

// GOALS -----------------------------------------------------------------
export async function addGoal(g: { year: number; quarter?: number | null; month?: number | null; parent_id?: string | null; title: string }) {
  const { supabase, user } = await requireUser();
  const title = g.title.trim().slice(0, 200);
  if (!title) return { error: "Give it a name" };
  const { error } = await supabase.from("goals").insert({
    user_id: user.id,
    year: Math.round(g.year),
    quarter: g.quarter && g.quarter >= 1 && g.quarter <= 4 ? g.quarter : null,
    month: g.month && g.month >= 1 && g.month <= 12 ? g.month : null,
    parent_id: g.parent_id ?? null,
    title,
  });
  refresh();
  return error ? { error: error.message } : { ok: true };
}

export async function setGoalStatus(id: string, status: "open" | "on_track" | "done") {
  if (!["open", "on_track", "done"].includes(status)) return;
  const { supabase, user } = await requireUser();
  await supabase.from("goals").update({ status }).eq("id", id).eq("user_id", user.id);
  refresh();
}

/** Which bigger goal this one is part of (shown as a small tag on Me). null clears it. */
export async function setGoalParent(id: string, parentId: string | null) {
  const { supabase, user } = await requireUser();
  if (parentId === id) return;
  await supabase.from("goals").update({ parent_id: parentId }).eq("id", id).eq("user_id", user.id);
  refresh();
}

export async function renameGoal(id: string, title: string) {
  const t = title.trim().slice(0, 200);
  if (!t) return;
  const { supabase, user } = await requireUser();
  await supabase.from("goals").update({ title: t }).eq("id", id).eq("user_id", user.id);
  refresh();
}

export async function deleteGoal(id: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("goals").delete().eq("id", id).eq("user_id", user.id);
  refresh();
}

// LIFE REMINDERS ---------------------------------------------------------
type ReminderInput = { id?: string; title: string; every_n: number; every_unit: string; next_due: string; lead_days: number };

export async function saveReminder(r: ReminderInput) {
  if (!isDay(r.next_due)) return { error: "Pick a date" };
  if (!["week", "month", "year"].includes(r.every_unit)) return { error: "Bad repeat" };
  const { supabase, user } = await requireUser();
  const row = {
    user_id: user.id,
    title: r.title.trim().slice(0, 120) || "Reminder",
    every_n: Math.max(1, Math.min(120, Math.round(r.every_n || 1))),
    every_unit: r.every_unit,
    next_due: r.next_due,
    lead_days: Math.max(0, Math.min(365, Math.round(r.lead_days || 0))),
  };
  const { error } = r.id ? await supabase.from("life_reminders").update(row).eq("id", r.id).eq("user_id", user.id) : await supabase.from("life_reminders").insert(row);
  refresh();
  return error ? { error: error.message } : { ok: true };
}

function advance(day: string, n: number, unit: string) {
  const d = new Date(day + "T12:00:00Z");
  if (unit === "week") d.setUTCDate(d.getUTCDate() + 7 * n);
  else if (unit === "month") d.setUTCMonth(d.getUTCMonth() + n);
  else d.setUTCFullYear(d.getUTCFullYear() + n);
  return d.toISOString().slice(0, 10);
}

/** Done: moves the next date on by the repeat, counted from today. */
export async function completeReminder(id: string, today: string) {
  if (!isDay(today)) return;
  const { supabase, user } = await requireUser();
  const { data: r } = await supabase.from("life_reminders").select("*").eq("id", id).eq("user_id", user.id).single();
  if (!r) return;
  await supabase.from("life_reminders").update({ last_done: today, next_due: advance(today, r.every_n, r.every_unit), last_notified: null }).eq("id", id);
  refresh();
}

export async function deleteReminder(id: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("life_reminders").delete().eq("id", id).eq("user_id", user.id);
  refresh();
}
