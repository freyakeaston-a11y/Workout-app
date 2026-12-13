/** Muscle groups used to group exercise history and score load progression. */
export const MUSCLE_GROUPS = ["Shoulders", "Back", "Chest", "Biceps", "Triceps", "Quads", "Glutes", "Hamstrings", "Calves", "Core", "Other"] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

const RULES: [RegExp, MuscleGroup][] = [
  [/rear delt|lateral|shoulder|ohp|overhead press|military|cuban|upright row|arnold|face pull/i, "Shoulders"],
  [/hamstring|ham curl|rdl|romanian|good morning|nordic|leg curl|deadlift/i, "Hamstrings"],
  [/crunch|plank|dead ?bug|knee raise|leg raise|ab |abs|core|sit.?up|russian/i, "Core"],
  [/tricep|skull|pushdown|dip|close.?grip|kickback|floor press/i, "Triceps"],
  [/curl(?!.*ham)|bicep|hammer/i, "Biceps"],
  [/hip thrust|glute|bridge|kickback|abduct/i, "Glutes"],
  [/squat|lunge|leg press|step.?up|extension|bulgarian/i, "Quads"],
  [/row|pull.?up|chin|lat |pulldown|back/i, "Back"],
  [/bench|chest|fly|press.?up|push.?up|pec/i, "Chest"],
  [/calf/i, "Calves"],
];

export function guessMuscle(name: string): MuscleGroup {
  for (const [re, g] of RULES) if (re.test(name)) return g;
  return "Other";
}

/** Strength from one session: best estimated one-rep max (Epley), or best reps for bodyweight moves. */
export function sessionStrength(sets: { reps: number; weight: number }[]) {
  const weighted = sets.filter((s) => s.weight > 0 && s.reps > 0);
  if (weighted.length) return Math.max(...weighted.map((s) => s.weight * (1 + s.reps / 30)));
  const reps = sets.map((s) => s.reps).filter((r) => r > 0);
  return reps.length ? Math.max(...reps) : 0;
}

export type ExerciseSeries = { exercise_id: string; name: string; group: MuscleGroup; points: { when: string; value: number }[] };

/**
 * Load score: 100 is where you started. 112 means your recent lifts are about 12% stronger
 * (estimated one-rep max, averaged over your last two sessions vs your first two).
 */
export function exerciseScore(points: { value: number }[]) {
  const v = points.map((p) => p.value).filter((x) => x > 0);
  if (v.length < 2) return null;
  const n = Math.min(2, Math.floor(v.length / 2)) || 1;
  const first = v.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const last = v.slice(-n).reduce((a, b) => a + b, 0) / n;
  return Math.round((last / first) * 100);
}

/** A group's score over time: at each session date, the average of each exercise's latest value vs its own start. */
export function groupTimeline(series: ExerciseSeries[]) {
  const dates = [...new Set(series.flatMap((s) => s.points.map((p) => p.when.slice(0, 10))))].sort();
  return dates
    .map((d) => {
      const idx = series
        .map((s) => {
          const upTo = s.points.filter((p) => p.when.slice(0, 10) <= d && p.value > 0);
          if (!upTo.length) return null;
          return (upTo[upTo.length - 1]!.value / upTo[0]!.value) * 100;
        })
        .filter((x): x is number => x != null);
      return idx.length ? { t: d + "T12:00:00", v: Math.round(idx.reduce((a, b) => a + b, 0) / idx.length) } : null;
    })
    .filter((x): x is { t: string; v: number } => !!x);
}
