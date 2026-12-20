import Link from "next/link";
import { ChevronRight } from "lucide-react";

export type SummaryPoint = { day: string; value: number | null; paused: boolean };

/** One health metric: today's number and details, then the last two weeks as bars. */
export function SummaryCard({ title, color, value, unit, lines, points, href, today }: { title: string; color: string; value: string; unit?: string; lines: { label: string; value: string }[]; points: SummaryPoint[]; href: string; today: string }) {
  const vals = points.filter((p) => !p.paused && p.value != null).map((p) => p.value!);
  const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  return (
    <section className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.12em] text-mute uppercase">{title}</div>
          <div className="font-display tabular text-[44px] leading-none font-semibold">{value}{unit && <span className="ml-1 font-sans text-[13px] font-medium text-mute">{unit}</span>}</div>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-mute">2-week average</div>
          <div className="font-display tabular text-[24px] leading-tight font-semibold">{avg ?? "–"}</div>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-line pt-3">
        {lines.map((l) => (
          <div key={l.label} className="flex items-baseline justify-between gap-2 text-[13px]">
            <dt className="text-mute">{l.label}</dt>
            <dd className="tabular font-semibold">{l.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex h-16 items-end gap-[3px]">
        {points.map((p) => (
          <Link key={p.day} href={`/me/day?d=${p.day}`} className="flex h-full flex-1 flex-col justify-end" title={`${p.day}: ${p.value ?? "–"}`}>
            <div style={{ height: `${p.paused ? 4 : Math.max(3, p.value ?? 0)}%`, background: p.paused || p.value == null ? "var(--color-line)" : color, opacity: p.day === today ? 1 : 0.7 }} />
          </Link>
        ))}
      </div>
      <Link href={href} className="mt-3 flex items-center justify-end gap-1 text-[12px] font-semibold text-accent">Full history <ChevronRight size={14} /></Link>
    </section>
  );
}
