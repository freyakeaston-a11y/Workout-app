import { requireUser } from "@/lib/supabase/server";
import { presetsOf, rulesOf } from "@/lib/meals-core";
import { PageHeader } from "@/components/page-header";
import { MealRulesForm } from "@/components/meals-bits";

export const dynamic = "force-dynamic";

export default async function MealSettingsPage() {
  const { supabase, user } = await requireUser();
  const [{ data: cfg }, { data: meals }] = await Promise.all([
    supabase.from("meal_config").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("saved_meals").select("id, name").eq("user_id", user.id).is("archived_at", null).order("name"),
  ]);
  return (
    <div>
      <PageHeader title="Meal settings" back="/meals" />
      <div className="space-y-8 px-4 pb-8">
        <section className="space-y-2.5">
          <h2 className="font-display text-[18px] font-bold">How each meal is suggested</h2>
          <MealRulesForm rules={rulesOf(cfg?.rules)} presets={presetsOf(cfg?.presets)} meals={meals ?? []} />
        </section>
      </div>
    </div>
  );
}
