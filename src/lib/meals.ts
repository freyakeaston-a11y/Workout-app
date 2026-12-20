import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, dayKeyOf, dayRange } from "@/lib/macros";
import { eventDays, type CalEvent } from "@/lib/calendar-core";
import { featureOn } from "@/lib/features";
import { mergeIngredients, pickSaved, PLAN_SLOTS, presetsOf, rulesOf, SLOT_SHARE, SLOT_WINDOW, type MacroSet, type PlanSlot, type SavedMeal, type Targets } from "@/lib/meals-core";

type Suggestion = { day: string; slot: PlanSlot; kind: "saved" | "new" | "out" | "travel" | "office"; title: string; saved_meal_id: string | null; ingredients: string[]; note: string | null } & MacroSet;

const NewMeals = z.object({
  meals: z.array(
    z.object({
      day: z.string().describe("YYYY-MM-DD, copied from the request"),
      slot: z.enum(["breakfast", "lunch", "dinner"]),
      title: z.string().describe("Short dish name"),
      kcal: z.number(),
      protein_g: z.number(),
      carbs_g: z.number(),
      fat_g: z.number(),
      fibre_g: z.number(),
      ingredients: z.array(z.string()).describe("One portion's shopping ingredients with amounts, e.g. '150g salmon fillet'"),
      note: z.string().describe("One line on how to make it"),
    }),
  ),
});

async function newMealIdeas(wanted: { day: string; slot: PlanSlot }[], targets: Targets, savedNames: string[]) {
  if (!wanted.length || !process.env.ANTHROPIC_API_KEY) return null;
  const goals = Object.entries(targets).filter(([, v]) => v).map(([k, v]) => `${k.replace("_g", "")}: ${v}${k === "kcal" ? "" : "g"}`).join(", ");
  const list = wanted.map((w) => `${w.day} ${w.slot} (aim for about ${Math.round(SLOT_SHARE[w.slot] * 100)}% of the day)`).join("\n");
  try {
    const res = await new Anthropic().beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 12000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(NewMeals) },
      system: "You are a practical home-cooking nutritionist. Suggest realistic, varied meals one person can make on a weeknight, with honest macro estimates.",
      messages: [
        {
          role: "user",
          content:
            `Suggest one meal for each of these slots:\n${list}\n\n` +
            `Daily targets: ${goals || "none set; keep meals balanced"}.\n` +
            (savedNames.length ? `They already have these saved meals, so suggest different ones: ${savedNames.slice(0, 40).join(", ")}.\n` : "") +
            `Reuse a few ingredients across the week to keep shopping short. Don't repeat a dish.`,
        },
      ],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) return null;
    return res.parsed_output.meals;
  } catch {
    return null;
  }
}

/**
 * Suggests breakfast, lunch and dinner for the days left in a week:
 * calendar plans at meal times mean eating out, travel days use the travel preset, Staffed weeks use office meals,
 * and the rest follow your rule for that meal. Slots you already planned or accepted are left alone.
 */
export async function generateSuggestions(client: SupabaseClient, userId: string, offset: number, weekStart: string, onlyDay?: { day: string; slot: PlanSlot; exclude: string[] }) {
  const today = dayKeyOf(new Date(), offset);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).filter((d) => d >= today && (!onlyDay || d === onlyDay.day));
  if (!days.length) return { count: 0, note: "That week is over." };
  const from = dayRange(days[0]!, offset).start.toISOString();
  const to = dayRange(days[days.length - 1]!, offset).end.toISOString();
  const [{ data: profile }, { data: cfg }, { data: saved }, { data: logged }, { data: existing }, { data: mode }] = await Promise.all([
    client.from("profiles").select("*").eq("id", userId).single(),
    client.from("meal_config").select("*").eq("user_id", userId).maybeSingle(),
    client.from("saved_meals").select("*").eq("user_id", userId).is("archived_at", null),
    client.from("activities").select("performed_at, data").eq("user_id", userId).eq("type", "meal").gte("performed_at", from).lt("performed_at", to),
    client.from("meal_suggestions").select("day, slot, status, saved_meal_id").eq("user_id", userId).gte("day", addDays(days[0]!, -1)).lte("day", days[days.length - 1]!),
    client.from("week_modes").select("mode").eq("user_id", userId).eq("week_start", weekStart).maybeSingle(),
  ]);
  const calendarOn = featureOn(profile?.features, "calendar");
  const { data: evs } = calendarOn
    ? await client.from("calendar_events").select("title, kind, all_day, start_at, end_at, start_day, end_day").eq("user_id", userId).gte("end_at", from).lte("start_at", to)
    : { data: [] as CalEvent[] };
  const rules = rulesOf(cfg?.rules);
  const presets = presetsOf(cfg?.presets);
  const targets: Targets = { kcal: profile?.target_kcal, protein_g: profile?.target_protein_g, carbs_g: profile?.target_carbs_g, fat_g: profile?.target_fat_g, fibre_g: profile?.target_fibre_g };
  const meals: SavedMeal[] = (saved ?? []).map((m) => ({ id: m.id, name: m.name, kcal: m.kcal, protein_g: m.protein_g, carbs_g: m.carbs_g, fat_g: m.fat_g, fibre_g: Number(m.fibre_g) || 0, ingredients: (m.ingredients as string[] | null) ?? [] }));
  const staffed = mode?.mode === "staffed";
  const taken = new Set((logged ?? []).map((a) => `${dayKeyOf(a.performed_at, offset)}|${(a.data as { meal?: string })?.meal}`));
  const accepted = new Set((existing ?? []).filter((e) => e.status === "accepted").map((e) => `${e.day}|${e.slot}`));

  const out: Suggestion[] = [];
  const wantNew: { day: string; slot: PlanSlot }[] = [];
  const used: Record<PlanSlot, string[]> = { breakfast: [], lunch: [], dinner: [] };
  const lastBySlot: Record<PlanSlot, string | null> = { breakfast: null, lunch: null, dinner: null };
  for (const e of existing ?? []) if (e.day === addDays(days[0]!, -1) && e.saved_meal_id) lastBySlot[e.slot as PlanSlot] = e.saved_meal_id;

  for (const day of days) {
    const dayEvents = ((evs ?? []) as CalEvent[]).filter((e) => eventDays(e, offset).includes(day));
    const travel = dayEvents.find((e) => e.kind === "travel");
    const weekday = (new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7 < 5;
    for (const slot of PLAN_SLOTS) {
      if (onlyDay && slot !== onlyDay.slot) continue;
      const key = `${day}|${slot}`;
      if (taken.has(key) || (accepted.has(key) && !onlyDay)) continue;
      const [ws, we] = SLOT_WINDOW[slot];
      const startLocal = Date.parse(day + "T00:00:00Z") + offset * 60000;
      const social = dayEvents.find((e) => e.kind === "social" && !e.all_day && Date.parse(e.start_at) < startLocal + we * 60000 && Date.parse(e.end_at) > startLocal + ws * 60000);
      const base = { day, slot, saved_meal_id: null, ingredients: [] as string[], note: null as string | null };
      if (social) {
        out.push({ ...base, kind: "out", title: social.title || "Eating out", ...presets.out, note: "Eating out: preset values, edit after if you know more" });
        continue;
      }
      if (travel) {
        out.push({ ...base, kind: "travel", title: `Travel: ${travel.title || SLOT_NAME_LOWER[slot]}`.slice(0, 80), ...presets.travel, note: "Travel day: preset values" });
        continue;
      }
      if (staffed && weekday && slot !== "breakfast") {
        out.push({ ...base, kind: "office", title: "Office " + SLOT_NAME_LOWER[slot], ...presets.office, note: "Staffed week: office meal" });
        continue;
      }
      const rule = rules[slot];
      let pick: SavedMeal | null = null;
      if (rule.mode === "fixed" || rule.mode === "rotate") {
        const list = rule.meals.map((id) => meals.find((m) => m.id === id)).filter((m): m is SavedMeal => !!m && !(onlyDay?.exclude ?? []).includes(m.id));
        pick = rule.mode === "fixed" ? (list[0] ?? null) : (list[(Math.round(Date.parse(day) / 86400000) % Math.max(1, list.length))] ?? null);
      } else if (rule.mode === "new") {
        wantNew.push({ day, slot });
        continue;
      }
      pick ??= pickSaved(meals, targets, slot, used[slot], lastBySlot[slot], onlyDay?.exclude);
      if (!pick) continue;
      used[slot].push(pick.id);
      lastBySlot[slot] = pick.id;
      out.push({ ...base, kind: "saved", title: pick.name, saved_meal_id: pick.id, ingredients: pick.ingredients, kcal: pick.kcal, protein_g: pick.protein_g, carbs_g: pick.carbs_g, fat_g: pick.fat_g, fibre_g: pick.fibre_g });
    }
  }

  let note: string | null = null;
  if (wantNew.length) {
    const ideas = await newMealIdeas(wantNew, targets, meals.map((m) => m.name));
    const r = (n: number) => Math.max(0, Math.round(n));
    for (const w of wantNew) {
      const idea = ideas?.find((x) => x.day === w.day && x.slot === w.slot);
      if (idea) {
        out.push({ day: w.day, slot: w.slot, kind: "new", title: idea.title.slice(0, 80), saved_meal_id: null, ingredients: idea.ingredients.slice(0, 30), note: idea.note.slice(0, 300), kcal: r(idea.kcal), protein_g: r(idea.protein_g), carbs_g: r(idea.carbs_g), fat_g: r(idea.fat_g), fibre_g: r(idea.fibre_g) });
      } else {
        const pick = pickSaved(meals, targets, w.slot, used[w.slot], lastBySlot[w.slot]);
        if (pick) out.push({ day: w.day, slot: w.slot, kind: "saved", title: pick.name, saved_meal_id: pick.id, ingredients: pick.ingredients, note: null, kcal: pick.kcal, protein_g: pick.protein_g, carbs_g: pick.carbs_g, fat_g: pick.fat_g, fibre_g: pick.fibre_g });
      }
    }
    if (!ideas) note = process.env.ANTHROPIC_API_KEY ? "Couldn't get new meal ideas just now, so these use your saved meals." : "New meal ideas need the Anthropic key, so these use your saved meals.";
  }

  if (out.length) {
    const { error } = await client.from("meal_suggestions").upsert(out.map((s) => ({ ...s, user_id: userId, status: "suggested", created_at: new Date().toISOString() })));
    if (error) return { count: 0, note: error.message };
  }
  if (!out.length && !meals.length) note = "Save a few meals first (Saved Workouts and Meals), or switch a meal to “Suggest new meals” in meal settings.";
  return { count: out.length, note };
}

const SLOT_NAME_LOWER: Record<PlanSlot, string> = { breakfast: "breakfast", lunch: "lunch", dinner: "dinner" };

export const DEFAULT_STAPLES = ["Toilet roll", "Toothpaste", "Shampoo", "Conditioner", "Deodorant", "Washing-up liquid", "Laundry detergent", "Bin bags", "Kitchen roll", "Hand soap"];

/** The shopping list for a week: ingredients of meals planned that week, things you added, and your staples. */
export async function loadShopping(client: SupabaseClient, userId: string, offset: number, weekStart: string) {
  const from = dayRange(weekStart, offset).start.toISOString();
  const to = dayRange(addDays(weekStart, 6), offset).end.toISOString();
  const [{ data: planned }, { data: items }, { data: cfg }] = await Promise.all([
    client.from("activities").select("title, data").eq("user_id", userId).eq("type", "meal").gte("performed_at", from).lt("performed_at", to),
    client.from("shopping_items").select("*").eq("user_id", userId).eq("week_start", weekStart).order("created_at"),
    client.from("meal_config").select("staples").eq("user_id", userId).maybeSingle(),
  ]);
  const ids = [...new Set((planned ?? []).map((a) => (a.data as { saved_meal_id?: string })?.saved_meal_id).filter((x): x is string => !!x))];
  const { data: savedRows } = ids.length ? await client.from("saved_meals").select("id, name, ingredients").in("id", ids) : { data: [] as { id: string; name: string; ingredients: string[] }[] };
  const byId = new Map((savedRows ?? []).map((m) => [m.id, m]));
  const lists = (planned ?? []).flatMap((a) => {
    const m = byId.get((a.data as { saved_meal_id?: string })?.saved_meal_id ?? "");
    return m && (m.ingredients ?? []).length ? [{ meal: m.name, items: m.ingredients as string[] }] : [];
  });
  const noIngredients = [...new Set((planned ?? []).filter((a) => {
    const m = byId.get((a.data as { saved_meal_id?: string })?.saved_meal_id ?? "");
    return m && !(m.ingredients ?? []).length;
  }).map((a) => a.title))];
  const ticks = (source: string) => new Map((items ?? []).filter((i) => i.source === source).map((i) => [i.name.toLowerCase(), i.checked as boolean]));
  const mealTicks = ticks("meal");
  const stapleTicks = ticks("staple");
  const fromMeals = mergeIngredients(lists).map((x) => ({ ...x, checked: mealTicks.get(x.name.toLowerCase()) ?? false }));
  const manual = (items ?? []).filter((i) => i.source === "manual").map((i) => ({ id: i.id as string, name: i.name as string, checked: !!i.checked }));
  const staples = ((cfg?.staples as string[] | null) ?? DEFAULT_STAPLES).map((name) => ({ name, checked: stapleTicks.get(name.toLowerCase()) ?? false }));
  const left = fromMeals.filter((x) => !x.checked).length + manual.filter((x) => !x.checked).length + staples.filter((x) => !x.checked).length;
  return { fromMeals, manual, staples, left, noIngredients, plannedCount: (planned ?? []).length };
}
