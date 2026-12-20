import type { DayScores } from "@/lib/scores";

/** Habits for one day. A missing value means "no data" and the day is left out, never counted as "no". */
export function inputsOf(d: DayScores): Record<string, boolean | null> {
  const out: Record<string, boolean | null> = {};
  for (const x of d.checkin?.inputs ?? []) out[x] = true;
  out["Trained or did an activity"] = d.detail.sessions > 0 ? true : d.checkin?.done ? false : null;
  out["Slept 7h or more"] = d.detail.sleep_minutes == null ? null : d.detail.sleep_minutes >= 420;
  out["Hit your water goal"] = d.detail.water_ml > 0 ? d.detail.water_ml >= d.detail.water_goal * 0.9 : null;
  out["Macros on target"] = d.macros.meals.length ? d.macros.hit : null;
  return out;
}

/** Feelings for one day, from the check-in only. */
export function outputsOf(d: DayScores): Record<string, boolean> | null {
  if (!d.checkin?.done) return null;
  const out: Record<string, boolean> = {};
  for (const x of d.checkin.outputs) out[x] = true;
  if (d.checkin.energy != null) out["Low energy"] = d.checkin.energy <= 2;
  if (d.checkin.anxiety != null) out["High anxiety"] = d.checkin.anxiety >= 4;
  if (d.detail.fun != null) out["A fun day"] = d.detail.fun >= 4;
  return out;
}

export type Insight = { key: string; input: string; output: string; withRate: number; withoutRate: number; n: number; text: string };

/**
 * Compares how often each feeling shows up on days with a habit vs days without it.
 * Needs at least 4 check-in days on each side, and a gap of 25 points or more to count.
 */
export function findInsights(days: DayScores[], inputOptions: string[], outputOptions: string[]): Insight[] {
  const rows = days.filter((d) => !d.paused).map((d) => ({ i: inputsOf(d), o: outputsOf(d) })).filter((r) => r.o);
  const inputNames = new Set([...inputOptions, "Trained or did an activity", "Slept 7h or more", "Hit your water goal", "Macros on target"]);
  const outputNames = new Set([...outputOptions, "Low energy", "High anxiety", "A fun day"]);
  const out: Insight[] = [];
  for (const input of inputNames) {
    const isCheckinInput = inputOptions.includes(input);
    for (const output of outputNames) {
      const isScale = ["Low energy", "High anxiety", "A fun day"].includes(output);
      // A check-in day counts as "without" a ticked habit only if it was a check-in day; feelings likewise.
      const known = rows.filter((r) => (isCheckinInput ? true : r.i[input] != null) && (isScale ? r.o![output] !== undefined : true));
      const withI = known.filter((r) => r.i[input] === true);
      const without = known.filter((r) => r.i[input] !== true);
      if (withI.length < 4 || without.length < 4) continue;
      const rate = (xs: typeof known) => xs.filter((r) => r.o![output] === true).length / xs.length;
      const a = rate(withI);
      const b = rate(without);
      if (Math.abs(a - b) < 0.25) continue;
      const pct = (x: number) => `${Math.round(x * 100)}%`;
      const lower = output.charAt(0).toLowerCase() + output.slice(1);
      const habit = input.charAt(0).toLowerCase() + input.slice(1);
      out.push({
        key: `${input}|${output}|${a > b ? "+" : "-"}`,
        input,
        output,
        withRate: a,
        withoutRate: b,
        n: known.length,
        text: `${output === "A fun day" ? "Fun days" : `Feeling ${lower}`} is ${a > b ? "more" : "less"} common on days with "${habit}": ${pct(a)} vs ${pct(b)}.`,
      });
    }
  }
  return out.sort((x, y) => Math.abs(y.withRate - y.withoutRate) - Math.abs(x.withRate - x.withoutRate));
}

/** A 0-100 day score from your habits and the basics. Only parts with data count. */
export function wellbeingOf(d: DayScores, inputOptions: string[]) {
  if (d.paused) return null;
  const parts: number[] = [];
  if (d.checkin?.done && inputOptions.length) parts.push(Math.min(100, (d.checkin.inputs.length / 3) * 100));
  if (d.scores.sleep != null) parts.push(d.scores.sleep);
  if (d.detail.water_ml > 0 && d.scores.hydration != null) parts.push(d.scores.hydration);
  if (d.detail.sessions > 0 || d.detail.steps != null) parts.push(d.scores.activity ?? 0);
  if (d.scores.fun != null) parts.push(d.scores.fun);
  return parts.length >= 2 ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : null;
}
