import type { SupabaseClient } from "@supabase/supabase-js";
import type { GoalPlan, GoalReview, HealthGoal } from "@/lib/health-goal";

export const QUICK_ACTIVITY_OPTIONS = [
  { key: "workout", label: "Workout", href: "/log/workout" },
  { key: "run", label: "Run", href: "/log/run" },
  { key: "swim", label: "Swim", href: "/log/swim" },
  { key: "steps", label: "Steps", href: "/hub/activity#steps" },
  { key: "yoga", label: "Yoga", href: "/log/activity?kind=yoga" },
  { key: "pilates", label: "Pilates", href: "/log/activity?kind=pilates" },
  { key: "walk", label: "Walk", href: "/log/activity?kind=walk" },
  { key: "hike", label: "Hike", href: "/log/activity?kind=hike" },
  { key: "cycle", label: "Cycle", href: "/log/activity?kind=cycle" },
  { key: "tennis", label: "Tennis", href: "/log/activity?kind=tennis" },
  { key: "padel", label: "Padel", href: "/log/activity?kind=padel" },
  { key: "hiit", label: "HIIT", href: "/log/activity?kind=hiit" },
  { key: "spin", label: "Spin", href: "/log/activity?kind=spin" },
  { key: "dance", label: "Dance", href: "/log/activity?kind=dance" },
  { key: "climb", label: "Climbing", href: "/log/activity?kind=climb" },
  { key: "other", label: "Other", href: "/log/activity?kind=other" },
] as const;
export const DEFAULT_QUICK = ["workout", "run", "swim", "steps", "yoga"];
export const QUICK_COOKIE = "qa";

export function quickOf(raw: string | string[] | null | undefined) {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : DEFAULT_QUICK;
  const keys = list.filter((k) => QUICK_ACTIVITY_OPTIONS.some((o) => o.key === k)).slice(0, 5);
  return (keys.length ? keys : DEFAULT_QUICK).map((k) => QUICK_ACTIVITY_OPTIONS.find((o) => o.key === k)!);
}

export type MySettings = {
  battle_with: string | null;
  quick_activities: string[];
  health_goal: HealthGoal;
  goal_plan: GoalPlan | null;
  goal_plan_at: string | null;
  goal_review: GoalReview | null;
  goal_review_at: string | null;
};

/** Owner-only settings (0012). Works, with defaults, before the migration is run. */
export async function mySettings(supabase: SupabaseClient, userId: string): Promise<MySettings> {
  const { data } = await supabase.from("my_settings").select("*").eq("user_id", userId).maybeSingle();
  return {
    battle_with: (data?.battle_with as string | null) ?? null,
    quick_activities: (data?.quick_activities as string[] | null) ?? DEFAULT_QUICK,
    health_goal: ((data?.health_goal as HealthGoal | null) ?? {}) as HealthGoal,
    goal_plan: (data?.goal_plan as GoalPlan | null) ?? null,
    goal_plan_at: (data?.goal_plan_at as string | null) ?? null,
    goal_review: (data?.goal_review as GoalReview | null) ?? null,
    goal_review_at: (data?.goal_review_at as string | null) ?? null,
  };
}
