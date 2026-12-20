/** Optional features. Each is off until switched on in Settings, and nothing reminds you about one that's off. */
export const FEATURES = [
  { key: "checkin", label: "Daily check-in", hint: "Fun, energy and anxiety each day, plus what you did and how you felt. Reminds you to fill in yesterday." },
  { key: "stats", label: "Stats and insights", hint: "Finds which habits go with how you feel. Needs the check-in." },
  { key: "warnings", label: "Warnings", hint: "Macros off for the week, too much load on low readiness, short sleep." },
  { key: "goals", label: "Goals", hint: "Year, quarter and month goals, with this month's at the top of Me." },
  { key: "reminders", label: "Life reminders", hint: "Dentist, taxes, pedicure: things that repeat and are easy to forget." },
  { key: "meals", label: "Meal suggestions and shopping", hint: "Suggests the week's meals from your calendar and saved meals, then makes a shopping list with a weekly “check we have” list." },
  { key: "calendar", label: "Calendar and time to self", hint: "Reads your Apple Calendar and suggests time to yourself, based on how busy you are and how you feel." },
] as const;
export type FeatureKey = (typeof FEATURES)[number]["key"];

export function featureOn(features: unknown, key: FeatureKey) {
  return ((features ?? {}) as Record<string, unknown>)[key] === true;
}

export const WEEK_MODES = [
  { key: "staffed", label: "Staffed", emoji: "💼", hint: "Long days, eating in the office" },
  { key: "holiday", label: "Holiday", emoji: "🌴", hint: "Taking it easy this week" },
  { key: "under", label: "Under", emoji: "🤒", hint: "Not feeling well" },
] as const;
export type WeekMode = (typeof WEEK_MODES)[number]["key"];

export const WARNING_KINDS = [
  { key: "macros", label: "Macros off track for the week" },
  { key: "load", label: "High load while readiness is low" },
  { key: "sleep", label: "Not enough sleep" },
] as const;
