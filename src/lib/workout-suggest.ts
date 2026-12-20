import { addDay, eventDays, weekdayOf, type CalEvent } from "@/lib/calendar-core";

export type WorkoutSuggestion = { day: string; templateId: string; name: string; why: string };

/**
 * Suggests workouts for the free days left in a week. Aims for one session per saved workout (up to 5),
 * counting what's already planned or done, avoids travel days, prefers days without evening plans,
 * spreads sessions out, and rotates through workouts starting with the one you did longest ago.
 */
export function suggestWorkouts(opts: {
  days: string[]; // the 7 days of the week
  today: string;
  busy: Set<string>; // days that already have a workout planned or done (or a rest day)
  events: CalEvent[];
  offset: number;
  templates: { id: string; name: string; last: string | null }[];
  skipDays?: Set<string>; // e.g. paused or unwell days
}): WorkoutSuggestion[] {
  const { days, today, busy, events, offset, templates } = opts;
  if (!templates.length) return [];
  const target = Math.min(templates.length, 5);
  let need = target - days.filter((d) => busy.has(d)).length;
  if (need <= 0) return [];
  const evOn = (d: string) => events.filter((e) => eventDays(e, offset).includes(d));
  const cands = days
    .filter((d) => d >= today && !busy.has(d) && !opts.skipDays?.has(d) && !evOn(d).some((e) => e.kind === "travel"))
    .map((d) => {
      const evening = evOn(d).some((e) => e.kind === "social" && !e.all_day && new Date(new Date(e.start_at).getTime() - offset * 60000).getUTCHours() >= 17);
      return { d, score: (evening ? -1 : 0) + (weekdayOf(d) >= 5 ? 0.3 : 0), why: evening ? "you have plans that evening, so go earlier" : "a free day in your calendar" };
    });
  const order = [...templates].sort((a, b) => (a.last ?? "").localeCompare(b.last ?? ""));
  const chosen: typeof cands = [];
  while (need > 0 && cands.length) {
    const near = (d: string) => [addDay(d, -1), addDay(d, 1)].some((x) => busy.has(x) || chosen.some((c) => c.d === x)) ? 1 : 0;
    cands.sort((a, b) => b.score - near(b.d) - (a.score - near(a.d)) || a.d.localeCompare(b.d));
    chosen.push(cands.shift()!);
    need--;
  }
  return chosen
    .sort((a, b) => a.d.localeCompare(b.d))
    .map((c, i) => ({ day: c.d, templateId: order[i % order.length]!.id, name: order[i % order.length]!.name, why: c.why }));
}
