import { initials } from "@/lib/format";

const tints = ["#5b7cff", "#ff7a45", "#2dd4bf", "#ffc24b", "#b69cff", "#ff8fb1"];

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
