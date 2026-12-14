/** Activities beyond the gym, runs and swims. MET values are typical moderate-effort figures. */
export const ACTIVITY_KINDS = [
  { key: "walk", label: "Walk", emoji: "🚶", met: 3.5 },
  { key: "hike", label: "Hike", emoji: "🥾", met: 6 },
  { key: "cycle", label: "Cycle", emoji: "🚴", met: 7.5 },
  { key: "yoga", label: "Yoga", emoji: "🧘", met: 3 },
  { key: "pilates", label: "Pilates", emoji: "🤸", met: 3.5 },
  { key: "tennis", label: "Tennis", emoji: "🎾", met: 7 },
  { key: "pickleball", label: "Pickleball", emoji: "🏓", met: 5 },
  { key: "padel", label: "Padel", emoji: "🎾", met: 6 },
  { key: "surf", label: "Surfing", emoji: "🏄", met: 5 },
  { key: "skate", label: "Ice skating", emoji: "⛸️", met: 6 },
  { key: "ski", label: "Skiing", emoji: "⛷️", met: 6.5 },
  { key: "golf", label: "Golf", emoji: "⛳", met: 4.5 },
  { key: "climb", label: "Climbing", emoji: "🧗", met: 7.5 },
  { key: "dance", label: "Dance", emoji: "💃", met: 5.5 },
  { key: "boxing", label: "Boxing", emoji: "🥊", met: 8 },
  { key: "hiit", label: "HIIT", emoji: "⚡", met: 8 },
  { key: "row", label: "Rowing", emoji: "🚣", met: 7 },
  { key: "spin", label: "Spin class", emoji: "🚲", met: 8.5 },
  { key: "football", label: "Football", emoji: "⚽", met: 7 },
  { key: "basketball", label: "Basketball", emoji: "🏀", met: 6.5 },
  { key: "other", label: "Other", emoji: "✨", met: 5 },
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number]["key"];
export type Intensity = "light" | "moderate" | "heavy";

export const INTENSITY: Record<Intensity, { label: string; factor: number; hr: number; hint: string }> = {
  light: { label: "Light", factor: 0.65, hr: 100, hint: "Could chat the whole time" },
  moderate: { label: "Moderate", factor: 1, hr: 125, hint: "Breathing harder, still talking" },
  heavy: { label: "Heavy", factor: 1.45, hr: 150, hint: "Hard to say more than a few words" },
};

export function kindOf(key: string) {
  return ACTIVITY_KINDS.find((k) => k.key === key) ?? ACTIVITY_KINDS[ACTIVITY_KINDS.length - 1]!;
}

/** Intensity from heart rate when a device gave one. */
export function intensityFromHr(avgHr: number): Intensity {
  return avgHr >= 140 ? "heavy" : avgHr >= 112 ? "moderate" : "light";
}

/** Rough kcal for an average adult (70 kg) when no device measured it. */
export function estimateKcal(kind: string, minutes: number, intensity: Intensity) {
  return Math.round(kindOf(kind).met * INTENSITY[intensity].factor * 70 * (minutes / 60));
}

export type ActivityData = {
  kind: string;
  minutes: number;
  intensity: Intensity;
  avg_hr?: number | null;
  max_hr?: number | null;
  kcal?: number | null;
  distance_km?: number | null;
  /** true when heart rate and kcal were estimated from intensity, not measured. */
  estimated: boolean;
  device_source?: string | null;
};
