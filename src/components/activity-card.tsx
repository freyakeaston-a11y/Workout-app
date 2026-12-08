import Link from "next/link";
import { Dumbbell, Footprints, Lock, MessageCircle, TrendingUp, Utensils, Waves } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { Reactions } from "@/components/reactions";
import { duration, kg, pacePer100m, pacePerKm, timeAgo } from "@/lib/format";
import type { FeedItem, MealData, RunData, SwimData } from "@/lib/types";

export const TYPE_STYLE = {
  workout: { color: "var(--color-lift)", icon: Dumbbell, label: "Workout" },
  run: { color: "var(--color-run)", icon: Footprints, label: "Run" },
  swim: { color: "var(--color-swim)", icon: Waves, label: "Swim" },
  meal: { color: "var(--color-meal)", icon: Utensils, label: "Food" },
} as const;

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
  if (item.type === "meal") {
    const d = item.data as unknown as MealData;
    return (
      <div className="grid grid-cols-4 gap-3">
        <Stat label="kcal" value={`${d.kcal}`} />
        <Stat label="Protein" value={`${d.protein_g}g`} />
        <Stat label="Carbs" value={`${d.carbs_g}g`} />
        <Stat label="Fat" value={`${d.fat_g}g`} />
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
  return (
    <article className="card rise overflow-hidden">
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
            <span>{meal ? meal.meal[0]!.toUpperCase() + meal.meal.slice(1) : style.label}</span>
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
        <h2 className="font-display text-[22px] leading-tight font-bold">{item.title}</h2>
        {item.notes && <p className={`mt-1 text-[15px] text-ink/80 ${full ? "whitespace-pre-wrap" : "line-clamp-2"}`}>{item.notes}</p>}

        {item.level_ups.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {item.level_ups.map((l) => (
              <li key={l.id} className="flex items-center gap-2 rounded-xl bg-accent/12 px-3 py-2 text-[14px] font-medium text-accent">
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
