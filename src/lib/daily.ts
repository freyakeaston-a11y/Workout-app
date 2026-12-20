/** Daily inputs and how-you-feel ratings shown on Me. Client-safe. Missing values stay missing, never zero. */

export type InputKind = { key: string; label: string; type: "yesno" | "minutes" | "count"; choices?: number[]; habit: (v: unknown) => boolean | null; habitLabel: string; bad?: boolean };
export const DAILY_INPUTS: InputKind[] = [
  { key: "loved_one", label: "Talked to a loved one", type: "yesno", habit: (v) => (typeof v === "boolean" ? v : null), habitLabel: "Talked to a loved one" },
  { key: "silence_min", label: "Time in silence", type: "minutes", choices: [0, 15, 30, 60, 90], habit: (v) => (typeof v === "number" ? v >= 30 : null), habitLabel: "30+ minutes of silence" },
  { key: "outside_min", label: "Time outside", type: "minutes", choices: [0, 15, 30, 60, 120], habit: (v) => (typeof v === "number" ? v >= 30 : null), habitLabel: "30+ minutes outside" },
  { key: "alcohol", label: "Alcoholic drinks", type: "count", choices: [0, 1, 2, 3, 4], habit: (v) => (typeof v === "number" ? v === 0 : null), habitLabel: "No alcohol" },
  { key: "caffeine_late", label: "Caffeine after 2pm", type: "yesno", habit: (v) => (typeof v === "boolean" ? v : null), habitLabel: "Caffeine after 2pm", bad: true },
  { key: "screens_off", label: "Screens off an hour before bed", type: "yesno", habit: (v) => (typeof v === "boolean" ? v : null), habitLabel: "Screens off before bed" },
  { key: "meditated", label: "Meditated or breathwork", type: "yesno", habit: (v) => (typeof v === "boolean" ? v : null), habitLabel: "Meditated" },
  { key: "saw_friends", label: "Saw friends", type: "yesno", habit: (v) => (typeof v === "boolean" ? v : null), habitLabel: "Saw friends" },
];

/** Each rated 1-5. `high` is how the insight names a day rated 4 or 5. */
export const FEELINGS: { key: string; label: string; low: string; high: string; emoji: string }[] = [
  { key: "happiness", label: "Happiness", low: "Low", high: "Happy", emoji: "😊" },
  { key: "anxiety", label: "Anxiety", low: "Calm", high: "Anxious", emoji: "😰" },
  { key: "tiredness", label: "Tiredness", low: "Rested", high: "Tired", emoji: "😴" },
  { key: "brain_fog", label: "Brain fog", low: "Clear", high: "Brain fog", emoji: "🌫️" },
  { key: "unwell", label: "Feeling unwell", low: "Well", high: "Unwell", emoji: "🤒" },
  { key: "stress", label: "Stress", low: "Relaxed", high: "Stressed", emoji: "😣" },
  { key: "focus", label: "Focus", low: "Scattered", high: "Focused", emoji: "🎯" },
  { key: "motivation", label: "Motivation", low: "Flat", high: "Motivated", emoji: "🔥" },
  { key: "sadness", label: "Sadness", low: "Fine", high: "Sad", emoji: "😔" },
  { key: "body", label: "Body feels good", low: "Achy", high: "Body feels good", emoji: "🧘" },
];

export const cleanInputs = (raw: unknown) => {
  const r = (raw ?? {}) as Record<string, unknown>;
  const out: Record<string, boolean | number> = {};
  for (const k of DAILY_INPUTS) {
    const v = r[k.key];
    if (k.type === "yesno" && typeof v === "boolean") out[k.key] = v;
    if (k.type !== "yesno" && typeof v === "number" && v >= 0 && v <= 1440) out[k.key] = Math.round(v);
  }
  return out;
};
export const cleanFeelings = (raw: unknown) => {
  const r = (raw ?? {}) as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const f of FEELINGS) {
    const v = r[f.key];
    if (typeof v === "number" && v >= 1 && v <= 5) out[f.key] = Math.round(v);
  }
  return out;
};
