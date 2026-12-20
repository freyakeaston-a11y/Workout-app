export const TEMPLATE_COLORS: Record<string, string> = {
  lime: "#8eaac8",
  orange: "#d4977f",
  aqua: "#86b8ae",
  amber: "#d9bc72",
  violet: "#b9a6d3",
  pink: "#e0a5b2",
};
export const colorOf = (c: string) => TEMPLATE_COLORS[c] ?? TEMPLATE_COLORS.lime!;
