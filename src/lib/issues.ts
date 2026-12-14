/** Health issues you can log on a day. */
export const ISSUES_LIST = [
  { key: "migraine", label: "Migraine", emoji: "🤕" },
  { key: "headache", label: "Headache", emoji: "😣" },
  { key: "cold", label: "Cold or flu", emoji: "🤧" },
  { key: "food_poisoning", label: "Food poisoning", emoji: "🤢" },
  { key: "stomach", label: "Stomach upset", emoji: "😖" },
  { key: "jet_lag", label: "Jet lag", emoji: "✈️" },
  { key: "injury", label: "Injury", emoji: "🩹" },
  { key: "period", label: "Period pain", emoji: "🩸" },
  { key: "poor_sleep", label: "Bad night", emoji: "🥱" },
  { key: "other", label: "Other", emoji: "📝" },
] as const;
export const issueOf = (k: string) => ISSUES_LIST.find((i) => i.key === k) ?? { key: k, label: k, emoji: "📝" };
