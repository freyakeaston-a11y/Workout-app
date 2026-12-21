import type { GoalPlan, GoalReview } from "@/lib/health-goal-schema";

export type { GoalPlan, GoalReview };

/** Things a goal can aim at. Several can be picked; each changes what the plan and the judging look at. */
export const AIMS = [
  { key: "lose_fat", label: "Lower body fat" },
  { key: "build_muscle", label: "Build muscle" },
  { key: "strength", label: "Get stronger" },
  { key: "cholesterol", label: "Lower cholesterol" },
  { key: "blood_pressure", label: "Lower blood pressure" },
  { key: "blood_sugar", label: "Steadier blood sugar" },
  { key: "endurance", label: "Run or swim further" },
  { key: "energy", label: "More energy" },
  { key: "sleep", label: "Sleep better" },
  { key: "gut", label: "Gut health" },
  { key: "maintain", label: "Maintain weight" },
  { key: "mobility", label: "Mobility and posture" },
] as const;

export const ACTIVITY_LEVELS = ["Mostly sitting", "Lightly active", "Active", "Very active"] as const;

export type HealthGoal = {
  aims?: string[];
  muscles?: string[];
  details?: string;
  age?: number | null;
  sex?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  target_weight_kg?: number | null;
  body_fat_pct?: number | null;
  activity_level?: string | null;
  diet?: string | null;
  avoid?: string | null;
  sessions_per_week?: number | null;
  by_when?: string | null;
};

export function hasGoal(g: HealthGoal | null | undefined) {
  return !!g && ((g.aims?.length ?? 0) > 0 || !!g.details?.trim());
}

export function goalSummary(g: HealthGoal) {
  const aims = (g.aims ?? []).map((k) => AIMS.find((a) => a.key === k)?.label ?? k);
  if (g.muscles?.length && (g.aims ?? []).includes("build_muscle")) {
    const i = aims.indexOf("Build muscle");
    if (i >= 0) aims[i] = `Build ${g.muscles.join(", ").toLowerCase()}`;
  }
  return aims.join(" · ") || g.details?.slice(0, 80) || "";
}

export function goalPrompt(g: HealthGoal) {
  const aims = (g.aims ?? []).map((k) => AIMS.find((a) => a.key === k)?.label ?? k);
  const lines = [
    aims.length ? `Aims: ${aims.join(", ")}` : null,
    g.muscles?.length ? `Muscles to build: ${g.muscles.join(", ")}` : null,
    g.details?.trim() ? `In their words: ${g.details.trim()}` : null,
    g.age ? `Age: ${g.age}` : null,
    g.sex ? `Sex: ${g.sex}` : null,
    g.height_cm ? `Height: ${g.height_cm} cm` : null,
    g.weight_kg ? `Weight: ${g.weight_kg} kg` : null,
    g.target_weight_kg ? `Target weight: ${g.target_weight_kg} kg` : null,
    g.body_fat_pct ? `Body fat: ${g.body_fat_pct}%` : null,
    g.activity_level ? `Day-to-day: ${g.activity_level}` : null,
    g.sessions_per_week ? `Can train ${g.sessions_per_week} times a week` : null,
    g.diet?.trim() ? `Eats: ${g.diet.trim()}` : null,
    g.avoid?.trim() ? `Avoids or can't eat: ${g.avoid.trim()}` : null,
    g.by_when?.trim() ? `By: ${g.by_when.trim()}` : null,
  ];
  return lines.filter(Boolean).join("\n");
}
