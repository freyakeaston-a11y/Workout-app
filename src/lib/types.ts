export type ActivityType = "workout" | "run" | "swim" | "meal" | "macros" | "week" | "activity";
export type Feel = "easy" | "doable" | "hard";
export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";

export type Profile = { id: string; username: string; display_name: string; avatar_path: string | null };

export type RunData = { distance_km: number; duration_s: number; splits_s: number[]; route_note?: string };
export type SwimData = { duration_s: number; pool_length_m: number; lengths: number };
export type MealData = {
  meal: MealSlot;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g?: number;
  estimated: boolean;
};
export type Macros = { kcal: number; protein_g: number; carbs_g: number; fat_g: number; fibre_g: number };
export type Targets = { kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fibre_g: number | null };
/** A day you hit your macros. */
export type MacrosDayData = { day: string; totals: Macros; targets: Targets; skipped: string[] };
/** Weekly macro summary. */
export type WeekData = { week_start: string; days_hit: number; days_logged: number; average: Macros; targets: Targets; hit_days: string[]; scores?: Record<string, number | null>; sessions?: number };
export type WorkoutData = { template_id?: string | null; duration_min?: number };

export type Activity = {
  id: string;
  user_id: string;
  type: ActivityType;
  title: string;
  notes: string | null;
  is_private: boolean;
  photo_path: string | null;
  performed_at: string;
  data: Record<string, unknown>;
  created_at: string;
};

export type LevelUp = {
  id: string;
  activity_id: string;
  kind: "heaviest_weight" | "most_reps" | "fastest_pace" | "longest_distance";
  label: string;
  value: number;
  previous: number | null;
};

export type SetRow = { exercise_id: string; set_number: number; reps: number; weight_kg: number };

export type FeedItem = Activity & {
  profile: Profile;
  photo_url: string | null;
  avatar_url: string | null;
  sets: (SetRow & { exercise_name: string })[];
  level_ups: LevelUp[];
  reactions: { user_id: string; emoji: string }[];
  comments: { id: string; user_id: string; body: string; created_at: string; author: string }[];
};

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const REACTIONS = ["🔥", "💪", "👏", "😮", "❤️"] as const;
