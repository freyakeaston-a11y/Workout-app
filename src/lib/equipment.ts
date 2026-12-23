/**
 * Barbell and dumbbell versions of the same lift. A dumbbell weight here is per dumbbell
 * (one dumbbell for hip thrusts and bridges). Factors are typical gym conversions:
 * each dumbbell ≈ factor × the barbell weight, because dumbbells need more control.
 */
export type Equipment = "barbell" | "dumbbell";

const RULES: { re: RegExp; factor: number; one?: boolean; dbName?: string }[] = [
  { re: /hip thrust|glute bridge|bridge/i, factor: 0.5, one: true },
  { re: /bench|chest press|floor press|incline press|decline press/i, factor: 0.4 },
  { re: /overhead press|shoulder press|military|ohp|push press|arnold/i, factor: 0.4 },
  { re: /row/i, factor: 0.45 },
  { re: /curl(?!.*(leg|ham))/i, factor: 0.5 },
  { re: /skull|lying (tricep|triceps) extension|french press|close.?grip/i, factor: 0.45 },
  { re: /romanian|rdl|stiff.?leg|deadlift|good morning/i, factor: 0.4 },
  { re: /lunge|split squat|bulgarian|step.?up/i, factor: 0.35 },
  // A squat's dumbbell version is the goblet squat: one dumbbell held at the chest, about 55% of the bar.
  { re: /squat/i, factor: 0.55, one: true, dbName: "Goblet" },
  { re: /shrug/i, factor: 0.45 },
  { re: /calf raise/i, factor: 0.4 },
];

/** Whether an exercise has both versions, and how they convert. Machines, cables and bodyweight moves have no toggle. */
export function conversionOf(name: string) {
  if (/machine|cable|smith|pulldown|pull.?up|chin|dip|push.?up|press.?up|plank|crunch|leg press|leg curl|leg extension|band|kettlebell/i.test(name)) return null;
  return RULES.find((r) => r.re.test(name)) ?? null;
}

/** What a lift's sets were done with when nothing was recorded: dumbbell if the name says so, else barbell. */
export function defaultEquipment(name: string): Equipment {
  return /dumbbell|goblet|\bdb\b|\bdbs\b/i.test(name) ? "dumbbell" : "barbell";
}

const roundTo = (v: number, step: number) => Math.round(v / step) * step;

/** Converts a weight between the two. Dumbbells round to 1 kg (2 kg above 10 kg), barbells to 2.5 kg. */
export function convertWeight(name: string, kg: number, from: Equipment, to: Equipment) {
  const c = conversionOf(name);
  if (!c || from === to || !(kg > 0)) return kg;
  if (to === "dumbbell") {
    const v = kg * c.factor;
    return Math.max(1, v > 10 ? roundTo(v, 2) : roundTo(v, 1));
  }
  return Math.max(2.5, roundTo(kg / c.factor, 2.5));
}

export function equipmentLabel(name: string, e: Equipment) {
  if (e === "barbell") return "barbell";
  return conversionOf(name)?.one ? "one dumbbell" : "each dumbbell";
}

/** The next weight up that you can actually pick: dumbbells come in 1 kg steps to 10 kg, then 2 kg. */
export function stepFor(e: Equipment | null | undefined) {
  return e === "dumbbell" ? (w: number) => (w >= 10 ? 2 : 1) : undefined;
}

/** The name on the toggle's second button: "Goblet" for squats, "Dumbbells" for the rest. */
export function dumbbellName(name: string) {
  return conversionOf(name)?.dbName ?? "Dumbbells";
}
