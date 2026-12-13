import type { MuscleGroup } from "@/lib/muscles";

/** Freya's four-day split, as in her "Four-Day Split" page. */
export const SPLIT: { key: string; name: string; eyebrow: string; color: string; exercises: { key: string; name: string; target: string; ref: string; sets: number; reps: number; group: MuscleGroup }[] }[] = [
  { key: "shoulders", name: "Shoulders", eyebrow: "Day 1", color: "lime", exercises: [
    { key: "ohp", name: "Barbell OHP / DB Shoulder Press", target: "3 x 8", ref: "20kg BB / 10-11kg DB", sets: 3, reps: 8, group: "Shoulders" },
    { key: "row", name: "Single Arm Row", target: "3 x 8", ref: "14kg", sets: 3, reps: 8, group: "Back" },
    { key: "lateral", name: "DB Lateral Raise", target: "3 x 10-12", ref: "4kg", sets: 3, reps: 10, group: "Shoulders" },
    { key: "reardelt", name: "DB Rear Delt Fly", target: "3 x 10-12", ref: "5kg", sets: 3, reps: 10, group: "Shoulders" },
    { key: "cuban", name: "Cuban Press / Upright Row", target: "3 x 10", ref: "~5kg", sets: 3, reps: 10, group: "Shoulders" },
  ]},
  { key: "arms", name: "Arms", eyebrow: "Day 2", color: "violet", exercises: [
    { key: "curl", name: "Barbell / DB Curl", target: "3 x 10", ref: "12kg BB / 7kg DB", sets: 3, reps: 10, group: "Biceps" },
    { key: "inclinecurl", name: "Incline DB Curl", target: "3 x 8", ref: "7kg", sets: 3, reps: 8, group: "Biceps" },
    { key: "otricep", name: "Overhead Tricep Extension", target: "3 x 9", ref: "10kg", sets: 3, reps: 9, group: "Triceps" },
    { key: "skull", name: "Skull Crusher / DB Floor Press", target: "3 x 10", ref: "~10kg BB", sets: 3, reps: 10, group: "Triceps" },
    { key: "hammer", name: "Hammer Curl", target: "3 x 10-12", ref: "6-7kg", sets: 3, reps: 10, group: "Biceps" },
  ]},
  { key: "quadsglutes", name: "Quads & Glutes", eyebrow: "Day 3", color: "orange", exercises: [
    { key: "squat", name: "Barbell Squat / Goblet Squat", target: "3 x 8", ref: "30-35kg BB / 22.5kg DB", sets: 3, reps: 8, group: "Quads" },
    { key: "heelsquat", name: "Heel-Elevated DB Squat", target: "3 x 10", ref: "15-20kg", sets: 3, reps: 10, group: "Quads" },
    { key: "bulgarian", name: "Bulgarian Split Squat", target: "3 x 8", ref: "20kg", sets: 3, reps: 8, group: "Quads" },
    { key: "hipthrust", name: "Hip Thrust", target: "3 x 10", ref: "35-40kg BB / 22.5kg DB", sets: 3, reps: 10, group: "Glutes" },
  ]},
  { key: "hamsglutes", name: "Hamstrings & Abs", eyebrow: "Day 4", color: "aqua", exercises: [
    { key: "slrdl", name: "Single Leg RDL", target: "3 x 8", ref: "20kg", sets: 3, reps: 8, group: "Hamstrings" },
    { key: "dbhamcurl", name: "Lying DB Hamstring Curl", target: "3 x 10", ref: "6-8kg", sets: 3, reps: 10, group: "Hamstrings" },
    { key: "deadbug", name: "Weighted Dead Bug", target: "3 x 10/side", ref: "2-4kg DB", sets: 3, reps: 10, group: "Core" },
    { key: "revcrunch", name: "Hanging Knee Raise / Bench Reverse Crunch", target: "3 x 12", ref: "bodyweight", sets: 3, reps: 12, group: "Core" },
  ]},
];

type Feel = "easy" | "doable" | "hard" | null;
type S = [number, number]; // [weight kg, reps]

/** Sessions saved in the Four-Day Split page (Oct 11 to Dec 13, 2026), for a one-time import. */
export const SPLIT_HISTORY: { date: string; day: string; ex: Record<string, { feel: Feel; sets: S[] }> }[] = [
  { date: "2026-10-11", day: "hamsglutes", ex: { slrdl: { feel: "doable", sets: [[18, 8], [18, 8], [18, 8]] }, dbhamcurl: { feel: "doable", sets: [[6, 10], [6, 8], [6, 8]] }, deadbug: { feel: "doable", sets: [[6, 6], [4, 8]] }, revcrunch: { feel: null, sets: [[0, 6], [0, 6], [0, 6]] } } },
  { date: "2026-10-13", day: "shoulders", ex: { ohp: { feel: "hard", sets: [[10, 8], [10, 6], [10, 7]] }, row: { feel: "hard", sets: [[15, 7], [15, 8], [15, 8]] }, lateral: { feel: "doable", sets: [[4, 10], [4, 10], [4, 10]] }, reardelt: { feel: "doable", sets: [[5, 8], [5, 8], [5, 8]] }, cuban: { feel: "hard", sets: [[5, 6], [5, 6], [5, 6]] } } },
  { date: "2026-10-31", day: "shoulders", ex: { ohp: { feel: "hard", sets: [[10, 8], [10, 8], [10, 6]] }, row: { feel: "easy", sets: [[16, 6], [16, 6], [16, 6]] }, lateral: { feel: "hard", sets: [[5, 8], [5, 8], [5, 8]] }, reardelt: { feel: "doable", sets: [[5, 8], [5, 8], [5, 8]] }, cuban: { feel: "doable", sets: [[5, 6], [5, 6], [5, 6]] } } },
  { date: "2026-11-01", day: "quadsglutes", ex: { squat: { feel: "doable", sets: [[35, 8], [35, 8], [35, 8]] }, heelsquat: { feel: "doable", sets: [[20, 8], [20, 8], [20, 8]] }, bulgarian: { feel: "hard", sets: [[20, 5], [20, 5], [20, 5]] }, hipthrust: { feel: "doable", sets: [[40, 8], [40, 8], [40, 8]] } } },
  { date: "2026-11-06", day: "shoulders", ex: { ohp: { feel: "hard", sets: [[11, 7], [11, 6], [11, 6]] }, row: { feel: "doable", sets: [[16, 7], [16, 7], [16, 7]] }, lateral: { feel: "doable", sets: [[5, 8], [5, 8], [5, 8]] }, reardelt: { feel: "doable", sets: [[5, 8], [5, 8], [5, 8]] }, cuban: { feel: null, sets: [[5, 6], [5, 6], [5, 6]] } } },
  { date: "2026-11-30", day: "quadsglutes", ex: { squat: { feel: null, sets: [[40, 8], [40, 8], [40, 8]] }, heelsquat: { feel: "doable", sets: [[22, 8], [22, 8], [22, 8]] }, bulgarian: { feel: "hard", sets: [[20, 6], [20, 6], [20, 6]] }, hipthrust: { feel: "hard", sets: [[40, 9], [40, 9], [40, 9]] } } },
  { date: "2026-12-10", day: "shoulders", ex: { ohp: { feel: "hard", sets: [[11, 7], [11, 5], [11, 5]] }, row: { feel: "doable", sets: [[16, 8], [16, 8], [16, 8]] }, lateral: { feel: "hard", sets: [[5, 8], [5, 9], [5, 9]] }, reardelt: { feel: "doable", sets: [[5, 9], [5, 9], [5, 9]] }, cuban: { feel: "hard", sets: [[6, 6], [6, 6], [6, 6]] } } },
  { date: "2026-12-12", day: "arms", ex: { curl: { feel: "doable", sets: [[7, 8], [7, 8], [7, 8]] }, inclinecurl: { feel: "doable", sets: [[6, 8], [6, 9], [6, 10]] }, otricep: { feel: "hard", sets: [[12, 8], [12, 8], [12, 8]] }, skull: { feel: "hard", sets: [[12, 8], [12, 8], [12, 8]] } } },
  { date: "2026-12-13", day: "quadsglutes", ex: { squat: { feel: "hard", sets: [[25, 8], [25, 8], [25, 8]] }, heelsquat: { feel: "hard", sets: [[22, 8], [22, 8], [22, 8]] }, bulgarian: { feel: null, sets: [[18, 7], [18, 7], [18, 7]] } } },
];
