import "server-only";
import { autoPosts } from "@/lib/privacy";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyFollowers } from "@/lib/notify";
import type { Macros, MacrosDayData, MealSlot, Targets, WeekData } from "@/lib/types";

export const MAIN_MEALS = ["breakfast", "lunch", "dinner"] as const;
/** How close to a target counts as hitting it. */
export const TOLERANCE = 0.1;
export const KEYS = ["kcal", "protein_g", "carbs_g", "fat_g", "fibre_g"] as const;
const ZERO: Macros = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fibre_g: 0 };

export type DayMeal = { id: string; title: string; slot: MealSlot; performed_at: string; is_private: boolean } & Macros;
export type DayView = {
  day: string;
  meals: DayMeal[];
  auto: Macros;
  override: Partial<Macros> | null;
  totals: Macros;
  skipped: string[];
  targets: Targets;
  complete: boolean;
  hit: boolean;
  posted: boolean;
};

/** Start and end (UTC) of a calendar day in the person's time zone. offset = minutes behind UTC. */
export function dayRange(day: string, offset: number) {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const start = new Date(Date.UTC(y, m - 1, d) + offset * 60000);
  return { start, end: new Date(start.getTime() + 86400000) };
}

export function dayKeyOf(date: Date | string, offset: number) {
  return new Date(new Date(date).getTime() - offset * 60000).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Monday of the week containing this day. */
export function mondayOf(day: string) {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const wd = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return addDays(day, -wd);
}

export function targetsOf(p: Record<string, unknown> | null | undefined): Targets {
  const n = (v: unknown) => (v == null || Number(v) <= 0 ? null : Number(v));
  return { kcal: n(p?.target_kcal), protein_g: n(p?.target_protein_g), carbs_g: n(p?.target_carbs_g), fat_g: n(p?.target_fat_g), fibre_g: n(p?.target_fibre_g) };
}

export function hasTargets(t: Targets) {
  return KEYS.some((k) => t[k] != null);
}

/** Every target you've set is within 10%. */
export function hitTargets(totals: Macros, t: Targets) {
  if (!hasTargets(t)) return false;
  // Fibre is a minimum: more is fine.
  return KEYS.every((k) => t[k] == null || (k === "fibre_g" ? totals[k] >= t[k]! * (1 - TOLERANCE) : Math.abs(totals[k] - t[k]!) <= t[k]! * TOLERANCE));
}

function sum(meals: Macros[]): Macros {
  return meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, protein_g: a.protein_g + m.protein_g, carbs_g: a.carbs_g + m.carbs_g, fat_g: a.fat_g + m.fat_g, fibre_g: a.fibre_g + m.fibre_g }), { ...ZERO });
}

function mealOf(row: { id: string; title: string; performed_at: string; is_private: boolean; data: Record<string, unknown> }): DayMeal {
  const d = row.data;
  return {
    id: row.id,
    title: row.title,
    performed_at: row.performed_at,
    is_private: row.is_private,
    slot: (d.meal as MealSlot) ?? "snack",
    kcal: Number(d.kcal) || 0,
    protein_g: Number(d.protein_g) || 0,
    carbs_g: Number(d.carbs_g) || 0,
    fat_g: Number(d.fat_g) || 0,
    fibre_g: Number(d.fibre_g) || 0,
  };
}

function buildDay(day: string, meals: DayMeal[], log: Record<string, unknown> | null, targets: Targets, posted: boolean): DayView {
  const auto = sum(meals);
  const override = log && KEYS.some((k) => log[k] != null) ? (Object.fromEntries(KEYS.filter((k) => log[k] != null).map((k) => [k, Number(log[k])])) as Partial<Macros>) : null;
  const totals = { ...auto, ...(override ?? {}) };
  const skipped = ((log?.skipped as string[]) ?? []).filter((s) => (MAIN_MEALS as readonly string[]).includes(s));
  const complete = MAIN_MEALS.every((s) => skipped.includes(s) || meals.some((m) => m.slot === s));
  return { day, meals, auto, override, totals, skipped, targets, complete, hit: complete && hitTargets(totals, targets), posted };
}

/** One person's food for one day, totals (auto-filled, or corrected by hand) and whether they hit their targets. */
export async function loadDay(client: SupabaseClient, userId: string, day: string, offset: number): Promise<DayView> {
  const { start, end } = dayRange(day, offset);
  const [{ data: acts }, { data: log }, { data: prof }, { data: post }] = await Promise.all([
    client.from("activities").select("id, title, performed_at, is_private, data").eq("user_id", userId).eq("type", "meal").gte("performed_at", start.toISOString()).lt("performed_at", end.toISOString()).order("performed_at"),
    client.from("day_logs").select("*").eq("user_id", userId).eq("day", day).maybeSingle(),
    client.from("profiles").select("target_kcal, target_protein_g, target_carbs_g, target_fat_g, target_fibre_g").eq("id", userId).single(),
    client.from("activities").select("id").eq("user_id", userId).eq("type", "macros").eq("data->>day", day).limit(1),
  ]);
  return buildDay(day, (acts ?? []).map(mealOf), log, targetsOf(prof), !!post?.length);
}

/** Posts "hit my macros" to the feed the first time a complete day lands on target. */
export async function maybePostDay(client: SupabaseClient, userId: string, day: string, offset: number) {
  const v = await loadDay(client, userId, day, offset);
  if (!v.hit || v.posted || day > dayKeyOf(new Date(), offset)) return v;
  const data: MacrosDayData = { day, totals: v.totals, targets: v.targets, skipped: v.skipped };
  const { start } = dayRange(day, offset);
  const { data: pref } = await client.from("profiles").select("auto_post").eq("id", userId).single();
  const quiet = !autoPosts(pref?.auto_post, "macros");
  const { data: row } = await client
    .from("activities")
    .insert({ user_id: userId, type: "macros", title: "Hit my macros", is_private: quiet, performed_at: new Date(Math.min(Date.now(), start.getTime() + 86400000 - 60000)).toISOString(), data })
    .select("id")
    .single();
  if (row && !quiet) {
    const { data: me } = await client.from("profiles").select("display_name").eq("id", userId).single();
    await notifyFollowers(userId, me?.display_name ?? "A friend", row.id, "hit their macros today").catch(() => {});
  }
  return { ...v, posted: true };
}

/** Seven days of macros, Monday to Sunday. */
export async function loadWeek(client: SupabaseClient, userId: string, weekStart: string, offset: number) {
  return loadDays(client, userId, weekStart, 7, offset);
}

/** Macros for n days in a row starting at firstDay. */
export async function loadDays(client: SupabaseClient, userId: string, firstDay: string, n: number, offset: number) {
  const days = Array.from({ length: n }, (_, i) => addDays(firstDay, i));
  const from = dayRange(days[0]!, offset).start;
  const to = dayRange(days[n - 1]!, offset).end;
  const [{ data: acts }, { data: logs }, { data: prof }, { data: posts }] = await Promise.all([
    client.from("activities").select("id, title, performed_at, is_private, data").eq("user_id", userId).eq("type", "meal").gte("performed_at", from.toISOString()).lt("performed_at", to.toISOString()),
    client.from("day_logs").select("*").eq("user_id", userId).gte("day", days[0]!).lte("day", days[n - 1]!),
    client.from("profiles").select("target_kcal, target_protein_g, target_carbs_g, target_fat_g, target_fibre_g").eq("id", userId).single(),
    client.from("activities").select("data").eq("user_id", userId).eq("type", "macros").gte("performed_at", from.toISOString()).lt("performed_at", to.toISOString()),
  ]);
  const targets = targetsOf(prof);
  const meals = (acts ?? []).map(mealOf);
  const postedDays = new Set((posts ?? []).map((p) => (p.data as { day?: string }).day));
  return days.map((day) =>
    buildDay(
      day,
      meals.filter((m) => dayKeyOf(m.performed_at, offset) === day),
      (logs ?? []).find((l) => l.day === day) ?? null,
      targets,
      postedDays.has(day),
    ),
  );
}

export function summarize(weekStart: string, week: DayView[]): WeekData {
  const logged = week.filter((d) => d.meals.length > 0 || d.override);
  const avg = (k: keyof Macros) => (logged.length ? Math.round(logged.reduce((n, d) => n + d.totals[k], 0) / logged.length) : 0);
  return {
    week_start: weekStart,
    days_hit: week.filter((d) => d.hit).length,
    days_logged: logged.length,
    average: { kcal: avg("kcal"), protein_g: avg("protein_g"), carbs_g: avg("carbs_g"), fat_g: avg("fat_g"), fibre_g: avg("fibre_g") },
    targets: week[0]?.targets ?? { kcal: null, protein_g: null, carbs_g: null, fat_g: null, fibre_g: null },
    hit_days: week.filter((d) => d.hit).map((d) => d.day),
  };
}

/** After a week ends, posts how it went (once). Runs in the background and from the morning job. */
export async function maybePostLastWeek(userId: string, offset: number) {
  const admin = createAdminClient();
  const today = dayKeyOf(new Date(), offset);
  const weekStart = addDays(mondayOf(today), -7);
  const { data: existing } = await admin.from("activities").select("id").eq("user_id", userId).eq("type", "week").eq("data->>week_start", weekStart).limit(1);
  if (existing?.length) return null;
  const week = await loadWeek(admin, userId, weekStart, offset);
  const { loadScores, SCORE_KEYS } = await import("@/lib/scores");
  const days = await loadScores(admin, userId, weekStart, 7, offset);
  const scores: Record<string, number | null> = {};
  for (const k of SCORE_KEYS) {
    const v = days.map((d) => d.scores[k]).filter((x): x is number => x != null);
    scores[k] = v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  }
  const data: WeekData = { ...summarize(weekStart, week), scores, sessions: days.reduce((n, d) => n + d.detail.sessions, 0) };
  const hasMacros = hasTargets(week[0]!.targets) && data.days_logged > 0;
  if (!hasMacros && !data.sessions) return null;
  const { data: pref } = await admin.from("profiles").select("auto_post").eq("id", userId).single();
  const quiet = !autoPosts(pref?.auto_post, "week");
  const { data: row } = await admin.from("activities").insert({ user_id: userId, type: "week", title: "My week", is_private: quiet, data }).select("id").single();
  if (row && !quiet) {
    const { data: me } = await admin.from("profiles").select("display_name").eq("id", userId).single();
    await notifyFollowers(userId, me?.display_name ?? "A friend", row.id, hasMacros ? `hit their macros ${data.days_hit} of 7 days last week` : `did ${data.sessions} sessions last week`).catch(() => {});
  }
  return row;
}

// Once an hour per person per server is plenty for the background checks.
const lastHousekeeping = new Map<string, number>();

/** Keeps the person's time zone current and posts last week's summary. Called after a page is sent. */
export async function housekeeping(userId: string, offset: number) {
  const prev = lastHousekeeping.get(userId);
  if (prev && Date.now() - prev < 3600000) return;
  lastHousekeeping.set(userId, Date.now());
  const admin = createAdminClient();
  await admin.from("profiles").update({ tz_offset: offset }).eq("id", userId).neq("tz_offset", offset);
  await maybePostLastWeek(userId, offset);
  // Days planned ahead post the morning after.
  const today = dayKeyOf(new Date(), offset);
  await maybePostDay(admin, userId, addDays(today, -1), offset).catch(() => null);
}
