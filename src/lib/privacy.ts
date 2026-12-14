/** What a follower can be allowed to see. Matches the keys used in the database (0006). */
export const SHARE_KEYS = [
  { key: "workouts", label: "Workouts", hint: "Gym sessions and lifts" },
  { key: "activities", label: "Activities", hint: "Runs, swims, hikes, yoga and the rest" },
  { key: "meals", label: "Meals", hint: "Meals and macro days" },
  { key: "sleep", label: "Sleep and steps", hint: "From your ring or watch" },
  { key: "scores", label: "Scores", hint: "Daily scores, water and weekly summaries" },
  { key: "plans", label: "Plans", hint: "Your week plan" },
] as const;
export type ShareKey = (typeof SHARE_KEYS)[number]["key"];

export const SHARE_PRESETS: { name: string; hint: string; keys: ShareKey[] }[] = [
  { name: "Level 1", hint: "Everything", keys: ["workouts", "activities", "meals", "sleep", "scores", "plans"] },
  { name: "Level 2", hint: "No sleep, scores or water", keys: ["workouts", "activities", "meals", "plans"] },
  { name: "Level 3", hint: "Workouts and activities only", keys: ["workouts", "activities"] },
];

export const DEFAULT_PUBLIC: ShareKey[] = ["workouts", "activities", "meals"];

export function presetOf(keys: string[]): string | null {
  const s = [...keys].sort().join();
  return SHARE_PRESETS.find((p) => [...p.keys].sort().join() === s)?.name ?? null;
}

/** Kinds of post that can go to the feed on their own. */
export const AUTO_POST = [
  { key: "workout", label: "Workouts" },
  { key: "activity", label: "Runs, swims and activities" },
  { key: "meal", label: "Meals" },
  { key: "macros", label: "“Hit my macros” days" },
  { key: "week", label: "Weekly summary" },
] as const;
export type AutoPostKey = (typeof AUTO_POST)[number]["key"];

export function autoPosts(prefs: unknown, key: AutoPostKey): boolean {
  const p = (prefs ?? {}) as Record<string, unknown>;
  return p[key] !== false;
}
