"use client";
import { useEffect, useRef, useState } from "react";

/** Simple line chart drawn at the real pixel size of its box. */
export function ProgressChart({ points, goal, goalLabel = "Goal", unit, color = "var(--color-accent)", height = 180 }: { points: { t: string; v: number }[]; goal?: number | null; goalLabel?: string; unit: string; color?: string; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(e!.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const vals = points.map((p) => p.v);
  const lo = Math.min(...vals, goal ?? Infinity);
  const hi = Math.max(...vals, goal ?? -Infinity);
  const pad = (hi - lo) * 0.15 || 1;
  const min = lo - pad;
  const max = hi + pad;
  const L = 36, R = 8, T = 10, B = 22;
  const x = (i: number) => L + (points.length === 1 ? 0 : (i / (points.length - 1)) * (w - L - R));
  const y = (v: number) => T + (1 - (v - min) / (max - min)) * (height - T - B);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const area = `${path} L${x(points.length - 1)},${height - B} L${x(0)},${height - B} Z`;
  const fmt = (t: string) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return (
    <div ref={ref} className="w-full" style={{ height }}>
      <svg width={w} height={height} role="img" aria-label={`Progress chart in ${unit}`}>
        <defs>
          <linearGradient id="pc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.28" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[min + pad, max - pad].map((v) => (
          <g key={v}>
            <line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-mute)">{Math.round(v)}</text>
          </g>
        ))}
        {goal != null && (
          <g>
            <line x1={L} x2={w - R} y1={y(goal)} y2={y(goal)} stroke="var(--color-accent)" strokeDasharray="4 4" opacity="0.7" />
            <text x={w - R} y={y(goal) - 5} textAnchor="end" fontSize="11" fill="var(--color-accent)">{goalLabel} {goal}</text>
          </g>
        )}
        <path d={area} fill="url(#pc-fill)" />
        <path d={path} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.v)} r="3.5" fill={color} />)}
        {points.length > 1 && w > 260 && (
          <>
            <text x={L} y={height - 5} fontSize="11" fill="var(--color-mute)">{fmt(points[0]!.t)}</text>
            <text x={w - R} y={height - 5} textAnchor="end" fontSize="11" fill="var(--color-mute)">{fmt(points.at(-1)!.t)}</text>
          </>
        )}
      </svg>
    </div>
  );
}
