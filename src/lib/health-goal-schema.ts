import { z } from "zod";

/** What Claude returns for a goal plan and a progress check (server only: keeps zod out of the browser). */
const Macro = z.object({
  kcal: z.number(),
  protein_g: z.number(),
  carbs_g: z.number(),
  fat_g: z.number(),
  fibre_g: z.number(),
});

export const GoalPlanSchema = z.object({
  headline: z.string().describe("One encouraging sentence naming the goal and the approach"),
  targets: Macro.extend({ why: z.string().describe("Two sentences on how these numbers were worked out") }),
  limits: z.array(z.object({ name: z.string().describe("e.g. Saturated fat, Added sugar, Salt, Alcohol"), amount: z.string().describe("e.g. under 20g a day"), why: z.string() })).describe("Daily limits that matter for this goal; empty if none"),
  eat_more: z.array(z.string()).describe("Foods to eat more of, each a short phrase"),
  eat_less: z.array(z.string()).describe("Foods to eat less of, each a short phrase"),
  weekly_activity: z.array(z.object({ name: z.string(), per_week: z.number(), minutes: z.number(), why: z.string() })).describe("The week's activity mix, e.g. strength 3x45min"),
  daily_steps: z.number(),
  workouts: z
    .array(
      z.object({
        name: z.string().describe("Short workout name, e.g. 'Glutes A'"),
        focus: z.string(),
        exercises: z.array(z.object({ name: z.string(), sets: z.number(), reps: z.number(), note: z.string() })),
      }),
    )
    .describe("One to three gym workouts that fit the goal (empty if strength work doesn't fit)"),
  meals: z
    .array(
      z.object({
        name: z.string(),
        slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
        kcal: z.number(),
        protein_g: z.number(),
        carbs_g: z.number(),
        fat_g: z.number(),
        fibre_g: z.number(),
        ingredients: z.array(z.string()),
        why: z.string(),
      }),
    )
    .describe("Four to six meals that suit the goal"),
  judged_on: z.array(z.object({ key: z.enum(["kcal", "protein", "fibre", "fat", "carbs", "activity", "steps", "strength", "sleep", "water"]), label: z.string(), weight: z.number().describe("0-1, all add to 1") })).describe("What the app scores you on for this goal and how much each counts"),
  caution: z.string().describe("One line: when to check with a doctor; empty if not needed"),
});
export type GoalPlan = z.infer<typeof GoalPlanSchema>;

export const GoalReviewSchema = z.object({
  score: z.number().describe("0-100: how well the last two weeks served the goal"),
  verdict: z.string().describe("Two sentences, warm and direct"),
  going_well: z.array(z.string()),
  change: z.array(z.object({ what: z.string(), how: z.string() })).describe("Up to three concrete changes"),
});
export type GoalReview = z.infer<typeof GoalReviewSchema>;

