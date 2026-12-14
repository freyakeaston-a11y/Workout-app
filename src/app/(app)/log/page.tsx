import Link from "next/link";
import { ChevronRight, Coffee, Cookie, Footprints, Sandwich, Target, UtensilsCrossed, Waves } from "lucide-react";
import { ACTIVITY_KINDS } from "@/lib/activities";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { NewTemplateButton } from "@/components/new-template-button";
import { colorOf } from "@/lib/colors";
import { SplitLoader } from "@/components/split-loader";
import { canImportSplitHistory } from "@/lib/split-owner";
import { SPLIT } from "@/lib/split";

export const dynamic = "force-dynamic";

const meals = [
  { slot: "breakfast", label: "Breakfast", icon: Coffee },
  { slot: "lunch", label: "Lunch", icon: Sandwich },
  { slot: "dinner", label: "Dinner", icon: UtensilsCrossed },
  { slot: "snack", label: "Snack", icon: Cookie },
];

export default async function LogPage() {
  const { supabase, user } = await requireUser();
  const [{ data: templates }, { data: imported }, owner] = await Promise.all([
    supabase.from("workout_templates").select("id, name, color, eyebrow, template_exercises(count)").eq("user_id", user.id).is("archived_at", null).order("position").order("created_at"),
    supabase.from("activities").select("id").eq("user_id", user.id).eq("type", "workout").like("data->>import_id", "split:%").limit(1),
    canImportSplitHistory(user.id),
  ]);
  // The split is "missing" if a day's workout doesn't exist yet or lacks some of the plan's exercises.
  const splitIds = (templates ?? []).filter((t) => SPLIT.some((d) => d.name.toLowerCase() === t.name.toLowerCase())).map((t) => t.id);
  const { data: splitRows } = splitIds.length
    ? await supabase.from("template_exercises").select("template_id, exercises(name)").in("template_id", splitIds)
    : { data: [] as { template_id: string; exercises: unknown }[] };
  const missingSplit = SPLIT.some((d) => {
    const t = (templates ?? []).find((x) => x.name.toLowerCase() === d.name.toLowerCase());
    if (!t) return true;
    const have = new Set((splitRows ?? []).filter((r) => r.template_id === t.id).map((r) => ((r.exercises as { name?: string } | null)?.name ?? "").toLowerCase()));
    return d.exercises.some((e) => !have.has(e.name.toLowerCase()));
  });
  const offerHistory = owner && !imported?.length;

  return (
    <div>
      <PageHeader title="Log" />
      <div className="space-y-7 px-4">
        <section>
          <h2 className="font-display mb-3 text-[18px] font-bold">Food</h2>
          <Link href="/food" className="card mb-2 flex items-center gap-3 p-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-meal/15 text-meal"><Target size={22} /></span>
            <span className="flex-1">
              <span className="block text-[15px] font-semibold">Today&apos;s macros</span>
              <span className="block text-[13px] text-mute">Meals, targets and saved meals</span>
            </span>
            <ChevronRight size={20} className="text-mute" />
          </Link>
          <div className="grid grid-cols-4 gap-2">
            {meals.map(({ slot, label, icon: Icon }) => (
              <Link key={slot} href={`/log/meal?slot=${slot}`} className="card flex flex-col items-center gap-2 px-1 py-4 active:scale-[0.97]">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-meal/15 text-meal"><Icon size={20} /></span>
                <span className="text-[13px] font-semibold">{label}</span>
              </Link>
            ))}
          </div>
        </section>
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-display text-[18px] font-bold">Workouts</h2>
            <Link href="/progress" className="text-[13px] font-semibold text-accent">Progress</Link>
          </div>
          {((missingSplit && (owner || !(templates ?? []).length)) || offerHistory) && <div className="mb-3"><SplitLoader offerHistory={offerHistory} /></div>}
          <div className="grid grid-cols-2 gap-3">
            {(templates ?? []).map((t) => {
              const count = (t.template_exercises as unknown as { count: number }[])[0]?.count ?? 0;
              return (
                <Link key={t.id} href={`/log/workout?template=${t.id}`} className="card relative overflow-hidden p-4 active:scale-[0.98]">
                  <span className="absolute inset-x-0 top-0 h-1" style={{ background: colorOf(t.color) }} />
                  {t.eyebrow && <div className="text-[11px] text-mute">{t.eyebrow}</div>}
                  <div className="font-display truncate text-[19px] font-bold">{t.name}</div>
                  <div className="mt-4 text-[13px] text-mute">
                    {count} exercise{count === 1 ? "" : "s"}
                  </div>
                </Link>
              );
            })}
            <NewTemplateButton />
          </div>
        </section>

        <section>
          <h2 className="font-display mb-3 text-[18px] font-bold">Activities</h2>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/log/run" className="card flex items-center gap-3 p-4 active:scale-[0.98]">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-run/15 text-run"><Footprints size={22} /></span>
              <span className="font-display text-[18px] font-bold">Run</span>
            </Link>
            <Link href="/log/swim" className="card flex items-center gap-3 p-4 active:scale-[0.98]">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-swim/15 text-swim"><Waves size={22} /></span>
              <span className="font-display text-[18px] font-bold">Swim</span>
            </Link>
          </div>
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
            {ACTIVITY_KINDS.map((k) => (
              <Link key={k.key} href={`/log/activity?kind=${k.key}`} className="card flex shrink-0 flex-col items-center gap-1 px-3 py-3 active:scale-[0.97]" style={{ minWidth: 84 }}>
                <span className="text-[22px] leading-none">{k.emoji}</span>
                <span className="text-[12px] font-semibold whitespace-nowrap">{k.label}</span>
              </Link>
            ))}
          </div>
        </section>

      </div>
    </div>
  );
}
