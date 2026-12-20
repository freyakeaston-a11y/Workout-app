import { initials } from "@/lib/format";

const tints = ["#8eaac8", "#d4977f", "#86b8ae", "#d9bc72", "#b9a6d3", "#e0a5b2"];

export function Avatar({ name, url, size = 40, seed }: { name: string; url?: string | null; size?: number; seed?: string }) {
  const key = (seed ?? name).split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const tint = tints[key % tints.length];
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="font-display flex shrink-0 items-center justify-center rounded-full font-bold"
      style={{ width: size, height: size, background: `${tint}22`, color: tint, fontSize: size * 0.38 }}
      aria-hidden
    >
      {initials(name) || "?"}
    </span>
  );
}
