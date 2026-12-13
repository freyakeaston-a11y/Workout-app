export const TEMPLATE_COLORS: Record<string, string> = {
  lime: "#5b7cff",
  orange: "#ff7a45",
  aqua: "#2dd4bf",
  amber: "#ffc24b",
  violet: "#b69cff",
  pink: "#ff8fb1",
};
export const colorOf = (c: string) => TEMPLATE_COLORS[c] ?? TEMPLATE_COLORS.lime!;
