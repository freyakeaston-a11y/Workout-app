/** "1:23:45" or "23:45" from seconds. */
export function duration(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? h + ":" : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

/** Parses "5:12", "1:02:03" or "312" (seconds) into seconds. Returns NaN when it can't. */
export function parseDuration(text: string) {
  const parts = text.trim().split(":").map((p) => p.trim());
  if (!parts.length || parts.some((p) => p === "" || isNaN(Number(p)))) return NaN;
  return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
}

/** Pace in "m:ss /km". */
export function pacePerKm(seconds: number, km: number) {
  if (!km) return "–";
  return `${duration(seconds / km)} /km`;
}

export function pacePer100m(seconds: number, meters: number) {
  if (!meters) return "–";
  return `${duration((seconds / meters) * 100)} /100m`;
}

export function kg(n: number) {
  return `${Number(n.toFixed(1))} kg`;
}

export function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function hoursMinutes(minutes: number) {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** Monday = 0. */
export function weekdayIndex(d: Date) {
  return (d.getDay() + 6) % 7;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
