import type { Feel } from "@/lib/types";

export type LastTime = { sets: { reps: number; weight: number }[]; feel: Feel | null; when: string };
export type Suggestion = { text: string; weight: number | null; reps: number | null };

/** Smallest sensible jump: 1 kg on light lifts, 2.5 kg otherwise. */
function step(w: number) {
  return w < 20 ? 1 : 2.5;
}
const round = (n: number) => Math.round(n * 4) / 4;

/**
 * What to do differently this time, from last session's sets and how it felt.
 * Easy: add weight. Doable: same weight, one more rep (or add weight once every set hits the target).
 * Hard: hold the weight until every set hits the target, or drop a step if reps fell well short.
 */
export function suggestNext(last: LastTime, targetReps: number | null): Suggestion {
  const top = Math.max(...last.sets.map((s) => s.weight));
  const atTop = last.sets.filter((s) => s.weight === top);
  const minReps = Math.min(...atTop.map((s) => s.reps));
  const goal = targetReps ?? Math.max(...atTop.map((s) => s.reps));
  const allHit = minReps >= goal;
  const bodyweight = top <= 0;
  const up = round(top + step(top));
  const down = round(Math.max(0, top - step(top)));

  if (bodyweight) {
    if (last.feel === "hard") return { text: `Repeat ${minReps} reps a set and focus on form.`, weight: null, reps: minReps };
    const add = last.feel === "easy" ? 2 : 1;
    return { text: `Aim for ${minReps + add} reps a set.`, weight: null, reps: minReps + add };
  }
  switch (last.feel) {
    case "easy":
      return { text: `Felt easy, so go up to ${up} kg.`, weight: up, reps: goal };
    case "hard":
      if (minReps < goal - 2) return { text: `Felt hard and reps dropped, so try ${down} kg and hit ${goal} reps.`, weight: down, reps: goal };
      return { text: `Felt hard, so stay at ${top} kg and aim for ${goal} reps on every set.`, weight: top, reps: goal };
    case "doable":
      if (allHit) return { text: `You hit every rep. Try ${up} kg, or ${goal + 1} reps at ${top} kg.`, weight: up, reps: goal };
      return { text: `Stay at ${top} kg and add a rep: aim for ${Math.min(goal, minReps + 1)}.`, weight: top, reps: Math.min(goal, minReps + 1) };
    default:
      if (allHit) return { text: `You hit every rep last time. Try ${up} kg.`, weight: up, reps: goal };
      return { text: `Stay at ${top} kg until every set hits ${goal} reps.`, weight: top, reps: goal };
  }
}
