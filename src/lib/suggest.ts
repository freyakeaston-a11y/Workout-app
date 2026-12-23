import type { Feel } from "@/lib/types";

export type LastTime = { sets: { reps: number; weight: number }[]; feel: Feel | null; when: string };
export type Suggestion = { text: string; weight: number | null };

/** Same rules as the Four-Day Split page: easy goes up about 5%, doable adds a rep, hard holds. */
/** step: the weight jump available (0.5 kg plates by default; dumbbells go up in 1 or 2 kg). */
export function suggestNext(last: LastTime, step?: (w: number) => number): Suggestion | null {
  const ws = last.sets.map((s) => s.weight).filter((w) => w > 0);
  if (!ws.length || !last.feel) return null;
  const w = Math.max(...ws);
  if (last.feel === "easy") {
    const inc = step ? step(w) : 0.5;
    let next = Math.round((w * 1.05) / inc) * inc;
    if (next <= w) next = w + inc;
    return { weight: next, text: `Felt easy last time. Try ${next}kg.` };
  }
  if (last.feel === "doable") return { weight: w, text: `Felt doable. Stay at ${w}kg and add a rep (filled in below).` };
  return { weight: w, text: `Felt hard. Stay at ${w}kg until it feels doable.` };
}
