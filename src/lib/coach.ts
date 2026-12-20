import type { DayScores } from "@/lib/scores";

/** A short, warm line for the top of Me, in the spirit of Oura's. */
export function encouragement(today: DayScores, yest: DayScores | undefined, hour: number, mode: string | null) {
  const r = today.detail.readiness;
  const sleepMin = today.detail.sleep_minutes;
  if (mode === "under") return "Go gently. Rest is the most useful thing you can do right now, and it counts.";
  if (mode === "holiday") return "Holiday mode is on. Nothing to keep up with: enjoy it.";
  if (mode === "staffed") return "Big week. The small things carry you: water, a short walk, an early night when you can.";
  if (r != null && r >= 85) return "You're well recovered. A great day to push a little, if you feel like it.";
  if (r != null && r >= 70) return "A solid base today. Keep a steady pace and listen to how you feel.";
  if (r != null) return "Your body is asking for an easier day. Taking it gently is part of getting stronger.";
  if (sleepMin != null && sleepMin < 390) return "A shorter night. Be kind to yourself today and aim for an earlier one tonight.";
  if (yest?.detail.fun != null && yest.detail.fun >= 4) return "Yesterday sounded like a good one. Here's to another.";
  if ((yest?.scores.activity ?? 0) >= 80) return "Strong day yesterday. Recovery today makes it count.";
  return hour < 12 ? "A fresh start. Every small step today adds up." : hour < 18 ? "Halfway through. You're doing better than you think." : "Wind down well. Tomorrow starts with tonight's sleep.";
}

/** Warnings, only from data that exists. Missing data never triggers one. */
export function warnings(days: DayScores[], todayIdx: number, off: string[]) {
  const out: { kind: string; text: string }[] = [];
  const today = days[todayIdx]!;
  // Macros: this week so far, any target off by more than 15% (1.5x the usual 10% range).
  if (!off.includes("macros")) {
    const logged = days.slice(0, todayIdx).filter((d) => d.macros.meals.length > 0 && !d.paused);
    const t = today.macros.targets;
    if (logged.length >= 2) {
      const labels = { kcal: "calories", protein_g: "protein", carbs_g: "carbs", fat_g: "fat", fibre_g: "fibre" } as const;
      const offBy = (Object.keys(labels) as (keyof typeof labels)[])
        .filter((k) => t[k])
        .map((k) => {
          const avg = logged.reduce((n, d) => n + d.macros.totals[k], 0) / logged.length;
          return { k, diff: (avg - t[k]!) / t[k]! };
        })
        .filter((x) => (x.k === "fibre_g" ? x.diff < -0.15 : Math.abs(x.diff) > 0.15));
      if (offBy.length) out.push({ kind: "macros", text: `This week your ${offBy.map((x) => `${labels[x.k]} ${x.diff > 0 ? "is" : "is"} ${Math.round(Math.abs(x.diff) * 100)}% ${x.diff > 0 ? "over" : "under"}`).join(", ")} target on average.` });
    }
  }
  // Load: hard training while readiness is low.
  if (!off.includes("load")) {
    const r = today.detail.readiness;
    const recent = days.slice(Math.max(0, todayIdx - 2), todayIdx + 1).reduce((n, d) => n + d.detail.load, 0);
    if (r != null && r < 70 && recent >= 120) out.push({ kind: "load", text: `Readiness is ${r} and you've trained hard the last few days. An easier session or a rest day would help you recover.` });
  }
  // Sleep: under 6.5 h last night, or under 7 h on average over the last three nights.
  if (!off.includes("sleep")) {
    const nights = days.slice(Math.max(0, todayIdx - 2), todayIdx + 1).map((d) => d.detail.sleep_minutes).filter((m): m is number => m != null);
    const last = today.detail.sleep_minutes;
    const avg = nights.length >= 2 ? nights.reduce((a, b) => a + b, 0) / nights.length : null;
    if ((last != null && last < 390) || (avg != null && avg < 420))
      out.push({ kind: "sleep", text: last != null && last < 390 ? `Only ${Math.floor(last / 60)}h ${last % 60}m of sleep last night. Try to protect tonight.` : "You've averaged under 7 hours of sleep these last nights." });
  }
  return out;
}
