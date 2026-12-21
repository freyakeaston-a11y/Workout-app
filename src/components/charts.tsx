/** Small server-rendered charts: no JavaScript, they stretch to the card's width. */

export type Series = { label: string; color: string; values: (number | null)[]; dashed?: boolean };

function scale(values: (number | null)[], fixed?: [number, number]) {
  if (fixed) return fixed;
  const v = values.filter((x): x is number => x != null);
  if (!v.length) return [0, 1] as [number, number];
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const pad = (hi - lo) * 0.15 || Math.max(1, hi * 0.1);
  return [Math.max(0, lo - pad), hi + pad] as [number, number];
}

/** Lines over time; gaps where data is missing (missing is never zero). */
export function LineCompare({ series, labels, height = 140, range, unit = "" }: { series: Series[]; labels: string[]; height?: number; range?: [number, number]; unit?: string }) {
  const n = labels.length;
  const [min, max] = scale(series.flatMap((s) => s.values), range);
  const W = 300;
  const x = (i: number) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => (1 - (v - min) / (max - min || 1)) * height;
  const paths = series.map((s) => {
    let d = "";
    let pen = false;
    s.values.forEach((v, i) => {
      if (v == null) return void (pen = false);
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
      pen = true;
    });
    return d;
  });
  return (
    <div>
      <div className="relative" style={{ height }}>
        <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1="0" x2={W} y1={height * f} y2={height * f} stroke="var(--color-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          {series.map((s, k) => (
            <path key={s.label} d={paths[k]} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={s.dashed ? "4 4" : undefined} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        {series.map((s) =>
          s.values.map((v, i) =>
            v == null ? null : (
              <span key={`${s.label}-${i}`} className="absolute h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card" style={{ left: `${(x(i) / W) * 100}%`, top: y(v), background: s.color }} />
            ),
          ),
        )}
        <span className="tabular absolute top-0 right-0 -translate-y-full text-[10px] text-mute">{Math.round(max)}{unit}</span>
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-mute">
        {labels.map((l, i) => (
          <span key={i} className={n > 8 && i % Math.ceil(n / 6) !== 0 && i !== n - 1 ? "invisible" : ""}>{l}</span>
        ))}
      </div>
    </div>
  );
}

/** Bars, one per day or week, with an optional goal line. */
export function Bars({ values, labels, color, goal, height = 110, unit = "", highlightLast = false }: { values: (number | null)[]; labels: string[]; color: string; goal?: number | null; height?: number; unit?: string; highlightLast?: boolean }) {
  const max = Math.max(1, ...values.map((v) => v ?? 0), goal ?? 0) * 1.08;
  return (
    <div>
      <div className="relative flex items-end gap-[3px]" style={{ height }}>
        {goal != null && goal > 0 && (
          <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-ink/40" style={{ bottom: (goal / max) * height }}>
            <span className="tabular absolute -top-3.5 right-0 bg-card px-0.5 text-[9px] text-mute">{Math.round(goal).toLocaleString("en-GB")}{unit}</span>
          </div>
        )}
        {values.map((v, i) => (
          <div key={i} className="flex h-full flex-1 flex-col justify-end">
            {v == null ? (
              <div className="h-[3px] rounded-sm bg-line" title="No data" />
            ) : (
              <div className="rounded-t-[3px]" style={{ height: Math.max(2, (v / max) * height), background: color, opacity: highlightLast && i !== values.length - 1 ? 0.55 : 1 }} />
            )}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[3px] text-center text-[9px] text-mute">
        {labels.map((l, i) => (
          <span key={i} className={`flex-1 ${values.length > 10 && i % 2 === 1 && i !== values.length - 1 ? "invisible" : ""}`}>{l}</span>
        ))}
      </div>
    </div>
  );
}

/** Horizontal comparison: two people's numbers side by side. */
export function VersusBar({ label, me, them, meColor, themColor, unit = "", max }: { label: string; me: number | null; them: number | null; meColor: string; themColor: string; unit?: string; max?: number }) {
  const top = max ?? Math.max(1, me ?? 0, them ?? 0);
  const fmt = (v: number | null) => (v == null ? "–" : `${Math.round(v).toLocaleString("en-GB")}${unit}`);
  return (
    <div>
      <div className="mb-1 text-[12px] font-semibold text-mute">{label}</div>
      {[
        { v: me, c: meColor, who: "You" },
        { v: them, c: themColor, who: "Them" },
      ].map((r) => (
        <div key={r.who} className="mb-1 flex items-center gap-2">
          <span className="w-9 text-[11px] text-mute">{r.who}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-raised">
            <div className="h-full rounded-full" style={{ width: `${r.v == null ? 0 : Math.min(100, (100 * r.v) / top)}%`, background: r.c }} />
          </div>
          <span className="tabular w-16 text-right text-[12px] font-semibold">{fmt(r.v)}</span>
        </div>
      ))}
    </div>
  );
}

export const shortDay = (day: string) => new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "narrow", timeZone: "UTC" });
export const dayNum = (day: string) => String(Number(day.slice(8, 10)));
export const weekLabel = (day: string) => new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** A tiny trend line for a row in a list. */
export function Sparkline({ values, color = "var(--color-accent)", width = 64, height = 22 }: { values: number[]; color?: string; width?: number; height?: number }) {
  if (values.length < 2) return <span style={{ width, height }} className="inline-block" />;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const x = (i: number) => (i / (values.length - 1)) * (width - 4) + 2;
  const y = (v: number) => height - 2 - ((v - lo) / (hi - lo || 1)) * (height - 4);
  return (
    <svg width={width} height={height} aria-hidden className="shrink-0">
      <path d={values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1]!)} r="2.2" fill={color} />
    </svg>
  );
}
