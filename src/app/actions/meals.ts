"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { dayRange, maybePostDay } from "@/lib/macros";
import { generateSuggestions } from "@/lib/meals";
import { MACRO_KEYS, PLAN_SLOTS, PRESET_KINDS, RULE_MODES, SLOT_HOUR, type PlanSlot } from "@/lib/meals-core";

const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const isSlot = (s: string): s is PlanSlot => (PLAN_SLOTS as readonly string[]).includes(s);

function refresh() {
  revalidatePath("/plan");
  revalidatePath("/meals");
  revalidatePath("/shopping");
  revalidatePath("/me");
  revalidatePath("/food");
}

async function ensureConfig() {
  const { supabase, user } = await requireUser();
  await supabase.from("meal_config").upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
  return { supabase, user };
}

export async function suggestMeals(weekStart: string) {
  if (!isDay(weekStart)) return { error: "Bad date" };
  const { supabase, user } = await requireUser();
  const { offset } = await viewerClock();
  const r = await generateSuggestions(supabase, user.id, offset, weekStart);
  refresh();
  return r;
}

/** Another option for one meal: a different saved meal (or a new idea if that meal is set to new ones). */
export async function swapSuggestion(day: string, slot: string, weekStart: string) {
  if (!isDay(day) || !isSlot(slot) || !isDay(weekStart)) return { error: "Bad request" };
  const { supabase, user } = await requireUser();
  const { offset } = await viewerClock();
  const { data: cur } = await supabase.from("meal_suggestions").select("saved_meal_id").eq("user_id", user.id).eq("day", day).eq("slot", slot).maybeSingle();
  await supabase.from("meal_suggestions").delete().eq("user_id", user.id).eq("day", day).eq("slot", slot);
  const r = await generateSuggestions(supabase, user.id, offset, weekStart, { day, slot, exclude: cur?.saved_meal_id ? [cur.saved_meal_id] : [] });
  refresh();
  return r;
}

export async function dismissSuggestion(day: string, slot: string) {
  if (!isDay(day) || !isSlot(slot)) return;
  const { supabase, user } = await requireUser();
  await supabase.from("meal_suggestions").update({ status: "dismissed" }).eq("user_id", user.id).eq("day", day).eq("slot", slot);
  refresh();
}

/** Plans the suggestion as a meal on that day. A new recipe is also saved to your meals, with its ingredients. */
export async function acceptSuggestion(day: string, slot: string) {
  if (!isDay(day) || !isSlot(slot)) return { error: "Bad request" };
  const { supabase, user } = await requireUser();
  const { data: s } = await supabase.from("meal_suggestions").select("*").eq("user_id", user.id).eq("day", day).eq("slot", slot).maybeSingle();
  if (!s || s.status === "accepted") return { ok: true };
  let savedId: string | null = s.saved_meal_id;
  if (s.kind === "new" && !savedId) {
    const { data: m } = await supabase
      .from("saved_meals")
      .insert({ user_id: user.id, name: s.title.slice(0, 80), kcal: s.kcal, protein_g: s.protein_g, carbs_g: s.carbs_g, fat_g: s.fat_g, fibre_g: s.fibre_g, ingredients: s.ingredients })
      .select("id")
      .single();
    savedId = m?.id ?? null;
  }
  const { offset } = await viewerClock();
  const when = new Date(dayRange(day, offset).start.getTime() + SLOT_HOUR[slot] * 3600000);
  const { error } = await supabase.from("activities").insert({
    user_id: user.id,
    type: "meal",
    title: s.title,
    is_private: true,
    performed_at: when.toISOString(),
    data: { meal: slot, kcal: s.kcal, protein_g: s.protein_g, carbs_g: s.carbs_g, fat_g: s.fat_g, fibre_g: s.fibre_g, estimated: s.kind !== "saved", saved_meal_id: savedId, note: s.note ?? undefined },
  });
  if (error) return { error: error.message };
  await supabase.from("meal_suggestions").update({ status: "accepted", saved_meal_id: savedId }).eq("user_id", user.id).eq("day", day).eq("slot", slot);
  await maybePostDay(supabase, user.id, day, offset).catch(() => null);
  refresh();
  return { ok: true };
}

export async function acceptAll(weekStart: string) {
  if (!isDay(weekStart)) return { error: "Bad date" };
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("meal_suggestions").select("day, slot").eq("user_id", user.id).eq("status", "suggested").gte("day", weekStart).lt("day", new Date(Date.parse(weekStart) + 7 * 86400000).toISOString().slice(0, 10));
  for (const s of data ?? []) await acceptSuggestion(s.day, s.slot);
  refresh();
  return { ok: true, count: (data ?? []).length };
}

export async function saveMealRules(rules: Record<string, { mode: string; meals: string[] }>, presets: Record<string, Record<string, unknown>>) {
  const cleanRules: Record<string, { mode: string; meals: string[] }> = {};
  for (const slot of PLAN_SLOTS) {
    const r = rules[slot];
    if (!r) continue;
    cleanRules[slot] = { mode: RULE_MODES.some((m) => m.key === r.mode) ? r.mode : "saved", meals: (r.meals ?? []).filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 7) };
  }
  const cleanPresets: Record<string, Record<string, number>> = {};
  for (const k of PRESET_KINDS) {
    const p = presets[k.key] ?? {};
    cleanPresets[k.key] = Object.fromEntries(MACRO_KEYS.map((m) => [m, Math.max(0, Math.min(5000, Math.round(Number(p[m]) || 0)))]));
  }
  const { supabase, user } = await ensureConfig();
  const { error } = await supabase.from("meal_config").update({ rules: cleanRules, presets: cleanPresets, updated_at: new Date().toISOString() }).eq("user_id", user.id);
  refresh();
  return error ? { error: error.message } : { ok: true };
}

export async function saveStaples(staples: string[]) {
  const clean = [...new Set(staples.map((s) => s.trim().slice(0, 60)).filter(Boolean))].slice(0, 80);
  const { supabase, user } = await ensureConfig();
  const { error } = await supabase.from("meal_config").update({ staples: clean, updated_at: new Date().toISOString() }).eq("user_id", user.id);
  refresh();
  return error ? { error: error.message } : { ok: true };
}

export async function tickItem(weekStart: string, source: "meal" | "staple" | "manual", name: string, checked: boolean) {
  if (!isDay(weekStart) || !name.trim()) return;
  const { supabase, user } = await requireUser();
  const { data: rows } = await supabase.from("shopping_items").select("id, name").eq("user_id", user.id).eq("week_start", weekStart).eq("source", source);
  const row = (rows ?? []).find((r) => r.name.toLowerCase() === name.trim().toLowerCase());
  if (row) await supabase.from("shopping_items").update({ checked }).eq("id", row.id);
  else await supabase.from("shopping_items").insert({ user_id: user.id, week_start: weekStart, source, name: name.trim().slice(0, 120), checked });
  refresh();
}

export async function addShoppingItem(weekStart: string, name: string) {
  if (!isDay(weekStart) || !name.trim()) return { error: "Type something first" };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("shopping_items").insert({ user_id: user.id, week_start: weekStart, source: "manual", name: name.trim().slice(0, 120) });
  refresh();
  return error && !/duplicate/.test(error.message) ? { error: error.message } : { ok: true };
}

export async function removeShoppingItem(id: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("shopping_items").delete().eq("id", id).eq("user_id", user.id);
  refresh();
}
