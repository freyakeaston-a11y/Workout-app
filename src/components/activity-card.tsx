import Link from "next/link";
import { Activity as ActivityIcon, CalendarCheck, Dumbbell, Footprints, Lock, MessageCircle, PartyPopper, Target, TrendingUp, Utensils, Waves } from "lucide-react";
import { Confetti } from "@/components/confetti";
import { Avatar } from "@/components/avatar";
import { Reactions } from "@/components/reactions";
import { duration, kg, pacePer100m, pacePerKm, timeAgo } from "@/lib/format";
import { INTENSITY, kindOf, type ActivityData } from "@/lib/activities";
import type { FeedItem, MacrosDayData, MealData, RunData, SwimData, Targets, WeekData } from "@/lib/types";

export const TYPE_STYLE = {
  workout: { color: "var(--color-lift)", icon: Dumbbell, label: "Workout" },
  run: { color: "var(--color-run)", icon: Footprints, label: "Run" },
  swim: { color: "var(--color-swim)", icon: Waves, label: "Swim" },
  meal: { color: "var(--color-meal)", icon: Utensils, label: "Food" },
  macros: { color: "var(--color-meal)", icon: Target, label: "Macros" },
  week: { color: "var(--color-meal)", icon: CalendarCheck, label: "Weekly summary" },
  activity: { color: "var(--color-run)", icon: ActivityIcon, label: "Activity" },
} as const;

const MACRO_LABELS = [
  ["kcal", "kcal", ""],
  ["protein_g", "Protein", "g"],
  ["carbs_g", "Carbs", "g"],
  ["fat_g", "Fat", "g"],
  ["fibre_g", "Fibre", "g"],
] as const;

function MacroVsTarget({ totals, targets }: { totals: Record<string, number>; targets: Targets }) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {MACRO_LABELS.map(([k, label, unit]) => (
        <div key={k} className="min-w-0">
          <div className="text-[11px] text-mute">{label}</div>
          <div className="font-display tabular truncate text-[18px] font-semibold">{Math.round(totals[k] ?? 0)}{unit}</div>
          {targets[k] != null && <div className="tabular text-[11px] text-mute">of {targets[k]}{unit}</div>}
        </div>
      ))}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-mute">{label}</div>
      <div className="font-display tabular truncate text-[20px] font-semibold">{value}</div>
    </div>
  );
}

function Stats({ item }: { item: FeedItem }) {
  if (item.type === "run") {
    const d = item.data as unknown as RunData;
    return (
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Distance" value={`${d.distance_km.toFixed(2)} km`} />
        <Stat label="Pace" value={pacePerKm(d.duration_s, d.distance_km).replace(" /km", "")} />
        <Stat label="Time" value={duration(d.duration_s)} />
      </div>
    );
  }
  if (item.type === "swim") {
    const d = item.data as unknown as SwimData;
    const m = d.pool_length_m * d.lengths;
    return (
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Distance" value={`${m} m`} />
        <Stat label="Pace" value={pacePer100m(d.duration_s, m).replace(" /100m", "")} />
        <Stat label="Lengths" value={`${d.lengths} × ${d.pool_length_m}m`} />
      </div>
    );
  }
  if (item.type === "activity") {
    const d = item.data as unknown as ActivityData;
    return (
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Time" value={`${d.minutes} min`} />
          <Stat label="Effort" value={INTENSITY[d.intensity]?.label ?? "Moderate"} />
          <Stat label={d.estimated ? "kcal (est.)" : "kcal"} value={d.kcal != null ? `${d.kcal}` : "–"} />
        </div>
        {(d.avg_hr != null || d.distance_km != null) && (
          <p className="tabular text-[12px] text-mute">
            {[d.distance_km != null && `${d.distance_km} km`, d.avg_hr != null && `avg ${d.avg_hr} bpm${d.estimated ? " (est.)" : ""}`, d.device_source && `from ${d.device_source}`].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>
    );
  }
  if (item.type === "macros") {
    const d = item.data as unknown as MacrosDayData;
    return <MacroVsTarget totals={d.totals} targets={d.targets} />;
  }
  if (item.type === "week") {
    const d = item.data as unknown as WeekData;
    const start = new Date(d.week_start + "T12:00:00");
    return (
      <div className="space-y-3">
        <div className="flex gap-1.5">
          {Array.from({ length: 7 }, (_, i) => {
            const day = new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10);
            const hit = d.hit_days.includes(day);
            return (
              <div key={i} className={`flex h-9 flex-1 items-center justify-center rounded-md text-[12px] font-semibold ${hit ? "bg-meal text-bg" : "bg-raised text-mute"}`}>
                {"MTWTFSS"[i]}
              </div>
            );
          })}
        </div>
        {d.scores && (
          <div className="grid grid-cols-5 gap-2 rounded-lg bg-raised/60 px-2 py-2.5 text-center">
            {(["activity", "macros", "sleep", "hydration", "fun"] as const).map((k) => (
              <div key={k}>
                <div className="tabular text-[17px] font-bold">{d.scores?.[k] ?? "–"}</div>
                <div className="text-[10px] text-mute capitalize">{k}</div>
              </div>
            ))}
          </div>
        )}
        {d.sessions != null && <p className="text-[14px]"><span className="font-semibold">{d.sessions} session{d.sessions === 1 ? "" : "s"}</span> of training and activity.</p>}
        {d.days_logged > 0 && (
          <>
            <p className="text-[14px]"><span className="font-semibold">{d.days_hit}/7 days</span> on macro target · {d.days_logged} logged. Daily average:</p>
            <MacroVsTarget totals={d.average} targets={d.targets} />
          </>
        )}
      </div>
    );
  }
  if (item.type === "meal") {
    const d = item.data as unknown as MealData;
    return (
      <div className="grid grid-cols-4 gap-3">
        <Stat label="kcal" value={`${d.kcal}`} />
        <Stat label="Protein" value={`${d.protein_g}g`} />
        <Stat label="Carbs" value={`${d.carbs_g}g`} />
        <Stat label="Fat" value={`${d.fat_g}g`} />
        <Stat label="Fibre" value={d.fibre_g != null ? `${d.fibre_g}g` : "–"} />
      </div>
    );
  }
  const byExercise = new Map<string, { sets: number; best: number; reps: number }>();
  let volume = 0;
  for (const s of item.sets) {
    const e = byExercise.get(s.exercise_name) ?? { sets: 0, best: 0, reps: 0 };
    e.sets++;
    if (s.weight_kg >= e.best) {
      e.best = s.weight_kg;
      e.reps = s.reps;
    }
    byExercise.set(s.exercise_name, e);
    volume += s.reps * s.weight_kg;
  }
  return (
    <div className="space-y-3">
      {(item.data.duration_min != null || item.data.kcal != null) && (
        <p className="tabular text-[12px] text-mute">
          {[item.data.duration_min != null && `${item.data.duration_min} min`, item.data.kcal != null && `${item.data.kcal} kcal`, item.data.avg_hr != null && `avg ${item.data.avg_hr} bpm`, item.data.device_source && `from ${item.data.device_source}`]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Exercises" value={`${byExercise.size}`} />
        <Stat label="Sets" value={`${item.sets.length}`} />
        <Stat label="Volume" value={volume >= 1000 ? `${(volume / 1000).toFixed(1)}t` : `${Math.round(volume)} kg`} />
      </div>
      {byExercise.size > 0 && (
        <ul className="divide-y divide-line/70 rounded-2xl bg-raised/60 px-3">
          {[...byExercise].slice(0, 5).map(([name, e]) => (
            <li key={name} className="flex items-center justify-between gap-3 py-2 text-[14px]">
              <span className="truncate">{name}</span>
              <span className="tabular shrink-0 text-mute">
                {e.sets} × {e.reps} {e.best > 0 ? `@ ${kg(e.best)}` : ""}
              </span>
            </li>
          ))}
          {byExercise.size > 5 && <li className="py-2 text-[13px] text-mute">+{byExercise.size - 5} more</li>}
        </ul>
      )}
    </div>
  );
}

export function ActivityCard({ item, me, full = false }: { item: FeedItem; me: string; full?: boolean }) {
  const style = TYPE_STYLE[item.type];
  const Icon = style.icon;
  const run = item.type === "run" ? (item.data as unknown as RunData) : null;
  const meal = item.type === "meal" ? (item.data as unknown as MealData) : null;
  const weightUps = item.level_ups.filter((l) => l.kind === "heaviest_weight");
  const weightUp = weightUps[0] ?? null;
  const otherUps = item.level_ups.filter((l) => l !== weightUp);
  return (
    <article className={`card rise relative overflow-hidden ${item.type === "week" ? "border-2 !border-meal/70 shadow-[0_0_0_4px_rgba(255,194,75,0.08)]" : ""}`}>
      {item.type === "week" && <div className="bg-meal/15 px-4 py-1.5 text-[11px] font-bold tracking-[0.12em] text-meal uppercase">Weekly summary</div>}
      {weightUp && <Confetti id={item.id} />}
      <div className="flex items-center gap-3 px-4 pt-4">
        <Link href={`/u/${item.profile.username}`}>
          <Avatar name={item.profile.display_name} url={item.avatar_url} seed={item.user_id} />
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/u/${item.profile.username}`} className="block truncate font-semibold">
            {item.user_id === me ? "You" : item.profile.display_name}
          </Link>
          <div className="flex items-center gap-1.5 text-[12px] text-mute">
            <Icon size={13} style={{ color: style.color }} />
            <span>{meal ? meal.meal[0]!.toUpperCase() + meal.meal.slice(1) : item.type === "activity" ? `${kindOf(String(item.data.kind)).emoji} ${kindOf(String(item.data.kind)).label}` : style.label}</span>
            <span>·</span>
            <span>{timeAgo(item.performed_at)}</span>
            {item.is_private && (
              <>
                <span>·</span>
                <Lock size={12} /> <span>Only you</span>
              </>
            )}
          </div>
        </div>
      </div>

      <Link href={`/activity/${item.id}`} className="block px-4 pt-3 pb-4">
        <h2 className="font-display text-[20px] leading-tight font-semibold">{item.title}</h2>
        {item.notes && <p className={`mt-1 text-[15px] text-ink/80 ${full ? "whitespace-pre-wrap" : "line-clamp-2"}`}>{item.notes}</p>}

        {weightUp && (
          <div className="relative mt-3 overflow-hidden rounded-lg border border-accent/40 bg-accent/10 px-3 py-3">
            <div className="flex items-center gap-2 text-[12px] font-bold tracking-[0.08em] text-accent uppercase">
              <PartyPopper size={15} /> Weight up
            </div>
            <div className="mt-1 text-[16px] font-semibold">{weightUp.label}</div>
            {weightUp.previous != null && (
              <div className="tabular text-[13px] text-mute">
                Up {kg(weightUp.value - Number(weightUp.previous))} from {kg(Number(weightUp.previous))}
              </div>
            )}
          </div>
        )}
        {otherUps.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {otherUps.map((l) => (
              <li key={l.id} className="flex items-center gap-2 rounded-lg bg-accent/10 px-3 py-2 text-[14px] font-medium text-accent">
                <TrendingUp size={16} className="shrink-0" />
                <span>Level up · {l.label}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4">
          <Stats item={item} />
        </div>

        {run && run.splits_s.length > 0 && <Splits splits={run.splits_s} />}
        {run?.route_note && <p className="mt-3 text-[13px] text-mute">Route: {run.route_note}</p>}
        {meal?.estimated && <p className="mt-2 text-[12px] text-mute">Macros estimated by AI</p>}
      </Link>

      {item.photo_url && (
        <Link href={`/activity/${item.id}`} className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.photo_url} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
        </Link>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2">
        <Reactions activityId={item.id} me={me} reactions={item.reactions} />
        <Link href={`/activity/${item.id}#comments`} className="flex h-10 items-center gap-1.5 rounded-full px-3 text-[14px] text-mute active:bg-raised">
          <MessageCircle size={18} />
          {item.comments.length > 0 && <span className="tabular">{item.comments.length}</span>}
        </Link>
      </div>
    </article>
  );
}

function Splits({ splits }: { splits: number[] }) {
  const fastest = Math.min(...splits);
  const slowest = Math.max(...splits);
  return (
    <div className="mt-4 space-y-1">
      <div className="text-[11px] text-mute">Splits</div>
      {splits.map((s, i) => {
        const pct = slowest === fastest ? 100 : 55 + ((slowest - s) / (slowest - fastest)) * 45;
        return (
          <div key={i} className="flex items-center gap-2 text-[13px]">
            <span className="tabular w-6 text-mute">{i + 1}</span>
            <div className="h-5 flex-1 rounded-md bg-raised">
              <div className="h-5 rounded-md" style={{ width: `${pct}%`, background: s === fastest ? "var(--color-run)" : "color-mix(in srgb, var(--color-run) 45%, transparent)" }} />
            </div>
            <span className="tabular w-12 text-right">{duration(s)}</span>
          </div>
        );
      })}
    </div>
  );
}
