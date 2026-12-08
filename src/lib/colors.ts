export const TEMPLATE_COLORS: Record<string, string> = {
  lime: "#c8f65d",
  orange: "#ff7a45",
  aqua: "#4cc9f0",
  amber: "#f7c948",
  violet: "#b69cff",
  pink: "#ff8fb1",
};
export const colorOf = (c: string) => TEMPLATE_COLORS[c] ?? TEMPLATE_COLORS.lime!;
