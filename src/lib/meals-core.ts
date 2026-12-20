/** Meal suggestions and the shopping list: rules, presets and picking. Pure functions, safe on the client. */

export const PLAN_SLOTS = ["breakfast", "lunch", "dinner"] as const;
export type PlanSlot = (typeof PLAN_SLOTS)[number];
export const SLOT_NAME: Record<PlanSlot, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" };
export const SLOT_HOUR: Record<PlanSlot, number> = { breakfast: 8, lunch: 13, dinner: 19 };
/** Local minutes: a social event overlapping this window means you're eating out. */
export const SLOT_WINDOW: Record<PlanSlot, [number, number]> = { breakfast: [6 * 60, 10 * 60 + 30], lunch: [11 * 60 + 30, 14 * 60 + 30], dinner: [18 * 60, 22 * 60 + 30] };
/** Share of the day's targets each meal aims for. */
export const SLOT_SHARE: Record<PlanSlot, number> = { breakfast: 0.25, lunch: 0.35, dinner: 0.4 };

export type RuleMode = "saved" | "fixed" | "rotate" | "new";
export type SlotRule = { mode: RuleMode; meals: string[] };
export type Rules = Record<PlanSlot, SlotRule>;
export const RULE_MODES: { key: RuleMode; label: string; hint: string }[] = [
  { key: "saved", label: "Best fit from saved meals", hint: "Picks the saved meal that best fits your targets, with variety" },
  { key: "fixed", label: "Always the same", hint: "e.g. always the smoothie" },
  { key: "rotate", label: "Alternate between a few", hint: "Takes turns, day by day" },
  { key: "new", label: "Suggest new meals", hint: "New recipes with ingredients, written to hit your macros" },
];

export function rulesOf(raw: unknown): Rules {
  const r = (raw ?? {}) as Record<string, Partial<SlotRule>>;
  const one = (s: PlanSlot): SlotRule => {
    const x = r[s] ?? {};
    const mode = RULE_MODES.some((m) => m.key === x.mode) ? (x.mode as RuleMode) : "saved";
    return { mode, meals: Array.isArray(x.meals) ? x.meals.filter((m) => typeof m === "string") : [] };
  };
  return { breakfast: one("breakfast"), lunch: one("lunch"), dinner: one("dinner") };
}

export type MacroSet = { kcal: number; protein_g: number; carbs_g: number; fat_g: number; fibre_g: number };
export const PRESET_KINDS = [
  { key: "out", label: "Eating out", hint: "A social plan at a meal time" },
  { key: "travel", label: "Travelling", hint: "Any day with travel" },
  { key: "office", label: "Office meal", hint: "Weekday lunch and dinner in a Staffed week" },
] as const;
export type PresetKind = (typeof PRESET_KINDS)[number]["key"];
export const PRESET_DEFAULTS: Record<PresetKind, MacroSet> = {
  out: { kcal: 900, protein_g: 40, carbs_g: 80, fat_g: 45, fibre_g: 8 },
  travel: { kcal: 750, protein_g: 30, carbs_g: 85, fat_g: 30, fibre_g: 6 },
  office: { kcal: 650, protein_g: 35, carbs_g: 65, fat_g: 25, fibre_g: 8 },
};
export function presetsOf(raw: unknown): Record<PresetKind, MacroSet> {
  const r = (raw ?? {}) as Record<string, Partial<MacroSet>>;
  const out = {} as Record<PresetKind, MacroSet>;
  for (const k of PRESET_KINDS) {
    const d = PRESET_DEFAULTS[k.key];
    const x = r[k.key] ?? {};
    out[k.key] = Object.fromEntries(Object.entries(d).map(([m, v]) => [m, typeof x[m as keyof MacroSet] === "number" ? (x[m as keyof MacroSet] as number) : v])) as MacroSet;
  }
  return out;
}

export const MACRO_KEYS = ["kcal", "protein_g", "carbs_g", "fat_g", "fibre_g"] as const;
export type Targets = Partial<Record<(typeof MACRO_KEYS)[number], number | null>>;
export type SavedMeal = { id: string; name: string; ingredients: string[] } & MacroSet;

/** How far a meal is from this slot's share of the targets (0 = spot on). Fibre only counts when short. */
export function distance(m: MacroSet, t: Targets, share: number) {
  let sum = 0;
  let n = 0;
  for (const k of MACRO_KEYS) {
    const target = t[k];
    if (!target) continue;
    const want = target * share;
    const diff = (m[k] - want) / want;
    sum += k === "fibre_g" ? Math.max(0, -diff) : Math.abs(diff);
    n++;
  }
  return n ? sum / n : 0;
}

/** Best saved meal for a slot: closest to targets, avoiding yesterday's meal and anything used a lot this week. */
export function pickSaved(meals: SavedMeal[], t: Targets, slot: PlanSlot, used: string[], yesterday: string | null, exclude: string[] = []): SavedMeal | null {
  const pool = meals.filter((m) => !exclude.includes(m.id));
  if (!pool.length) return null;
  const score = (m: SavedMeal) => distance(m, t, SLOT_SHARE[slot]) + (m.id === yesterday ? 0.6 : 0) + used.filter((u) => u === m.id).length * 0.3;
  return [...pool].sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name))[0]!;
}

/** Merges ingredient lines across meals: identical lines (ignoring case) are counted. */
export function mergeIngredients(lists: { meal: string; items: string[] }[]) {
  const map = new Map<string, { name: string; count: number; meals: string[] }>();
  for (const { meal, items } of lists) {
    for (const raw of items) {
      const name = raw.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const cur = map.get(key) ?? { name, count: 0, meals: [] };
      cur.count++;
      if (!cur.meals.includes(meal)) cur.meals.push(meal);
      map.set(key, cur);
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const parseLines = (s: string) => [...new Set(s.split(/\n/).map((x) => x.trim()).filter(Boolean))].slice(0, 60);
