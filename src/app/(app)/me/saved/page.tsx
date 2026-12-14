import Link from "next/link";
import { ChevronRight, Target, TrendingUp } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { SavedMeals } from "@/components/saved-meals";
import { NewTemplateButton } from "@/components/new-template-button";
import { ArchiveButton } from "@/components/archived-list";
import { colorOf } from "@/lib/colors";
import { kg } from "@/lib/format";

export const dynamic = "force-dynamic";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-[18px] font-bold">{title}</h2>
        {hint && <span className="text-[12px] text-mute">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

export default async function SavedPage() {
  const { supabase, user } = await requireUser();
  const [{ data: templates }, { data: meals }, { data: goals }] = await Promise.all([
    supabase.from("workout_templates").select("id, name, color, eyebrow, archived_at, template_exercises(count)").eq("user_id", user.id).order("position").order("created_at"),
    supabase.from("saved_meals").select("*").eq("user_id", user.id).order("name"),
    supabase.from("exercises").select("id, name, goal_weight_kg, goal_reps").eq("user_id", user.id).order("name"),
  ]);
  const active = (templates ?? []).filter((t) => !t.archived_at);
  const archived = (templates ?? []).filter((t) => t.archived_at);
  const activeMeals = (meals ?? []).filter((m) => !m.archived_at);
  const archivedMeals = (meals ?? []).filter((m) => m.archived_at);

  return (
    <div>
      <PageHeader title="Saved" back="/me" />
      <div className="space-y-8 px-4 pb-8">
        <Section title="Workouts" hint="Tap to edit, share or archive">
          <div className="grid grid-cols-2 gap-3">
            {active.map((t) => {
              const count = (t.template_exercises as unknown as { count: number }[])[0]?.count ?? 0;
              return (
                <Link key={t.id} href={`/log/templates/${t.id}`} className="card relative overflow-hidden p-4 active:scale-[0.98]">
                  <span className="absolute inset-y-0 left-0 w-1" style={{ background: colorOf(t.color) }} />
                  {t.eyebrow && <div className="text-[11px] text-mute">{t.eyebrow}</div>}
                  <div className="truncate text-[17px] font-semibold">{t.name}</div>
                  <div className="mt-3 text-[12px] text-mute">{count} exercise{count === 1 ? "" : "s"}</div>
                </Link>
              );
            })}
            <NewTemplateButton />
          </div>
        </Section>

        <Section title="Saved meals" hint="Drop into any day">
          <SavedMeals meals={activeMeals} />
        </Section>

        {(archived.length > 0 || archivedMeals.length > 0) && (
          <Section title="Archived" hint="Hidden from Log; history kept">
            <ul className="card divide-y divide-line">
              {archived.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                  <Link href={`/log/templates/${t.id}`} className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{t.name}</div>
                    <div className="text-[12px] text-mute">Workout</div>
                  </Link>
                  <ArchiveButton kind="workout" id={t.id} archived />
                </li>
              ))}
              {archivedMeals.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{m.name}</div>
                    <div className="text-[12px] text-mute">Meal · {m.kcal} kcal</div>
                  </div>
                  <ArchiveButton kind="meal" id={m.id} archived />
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Exercises and goals">
          <Link href="/progress" className="card flex items-center gap-3 p-4">
            <TrendingUp size={18} className="text-accent" />
            <span className="flex-1 text-[15px] font-semibold">Progress by muscle group</span>
            <ChevronRight size={18} className="text-mute" />
          </Link>
          {(goals ?? []).length > 0 && (
            <ul className="card divide-y divide-line">
              {(goals ?? []).map((g) => {
                const has = g.goal_weight_kg != null || g.goal_reps != null;
                return (
                  <li key={g.id}>
                    <Link href={`/exercise/${g.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-raised">
                      <span className="min-w-0 flex-1 truncate text-[15px]">{g.name}</span>
                      {has ? (
                        <span className="tabular flex items-center gap-1 text-[13px] font-semibold text-accent">
                          <Target size={13} />
                          {g.goal_weight_kg != null ? kg(Number(g.goal_weight_kg)) : ""}
                          {g.goal_reps != null ? ` × ${g.goal_reps}` : ""}
                        </span>
                      ) : (
                        <span className="text-[13px] text-mute">Set goal</span>
                      )}
                      <ChevronRight size={16} className="text-mute" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
