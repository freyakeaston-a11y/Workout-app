import Link from "next/link";
import { Settings, ShoppingCart } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays, mondayOf } from "@/lib/macros";
import { featureOn } from "@/lib/features";
import { PLAN_SLOTS, type PlanSlot } from "@/lib/meals-core";
import { SideMenu } from "@/components/side-menu";
import { FeatureOff } from "@/components/feature-off";
import { SuggestActions, SuggestionCard, type SuggestionView } from "@/components/meals-bits";

export const dynamic = "force-dynamic";
const dayLabel = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

export default async function MealsPage({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const sp = await searchParams;
  const [{ supabase, user }, { todayKey, weekday }] = await Promise.all([requireUser(), viewerClock()]);
  const next = sp.w ? sp.w === "next" : weekday >= 5;
  const weekStart = addDays(mondayOf(todayKey), next ? 7 : 0);
  const [{ data: p }, { data: rows }] = await Promise.all([
    supabase.from("profiles").select("features").eq("id", user.id).single(),
    supabase.from("meal_suggestions").select("*").eq("user_id", user.id).gte("day", weekStart).lte("day", addDays(weekStart, 6)).neq("status", "dismissed"),
  ]);
  const list = (rows ?? []) as SuggestionView[];
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).filter((d) => d >= todayKey);
  const open = list.filter((s) => s.status === "suggested").length;
  const order = (s: PlanSlot) => PLAN_SLOTS.indexOf(s);
  return (
    <div>
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-bg/85 px-4 pt-3 pb-3 backdrop-blur-xl">
        <SideMenu />
        <h1 className="font-display flex-1 text-[26px] font-bold">Meals</h1>
        <Link href="/shopping" aria-label="Shopping list" className="flex h-10 w-10 items-center justify-center rounded-full bg-raised"><ShoppingCart size={18} /></Link>
        <Link href="/meals/settings" aria-label="Meal settings" className="flex h-10 w-10 items-center justify-center rounded-full bg-raised"><Settings size={18} /></Link>
      </header>
      <div className="space-y-4 px-4 pb-8">
        {!featureOn(p?.features, "meals") && <FeatureOff feature="meals" text="Meal suggestions are off, so the shopping list won't show on Me at weekends." />}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-raised p-1 text-center text-[13px] font-semibold">
          <Link href="/meals?w=this" className={`rounded-lg py-2 ${!next ? "bg-card text-ink" : "text-mute"}`}>This week</Link>
          <Link href="/meals?w=next" className={`rounded-lg py-2 ${next ? "bg-card text-ink" : "text-mute"}`}>Next week</Link>
        </div>
        <p className="text-[13px] text-mute">Suggestions skip meals you&apos;ve already planned. Plans in your calendar at meal times count as eating out, travel days and Staffed weeks use your presets. Tap ✓ to plan a meal; its ingredients go on the shopping list.</p>
        <SuggestActions weekStart={weekStart} hasSuggestions={list.length > 0} open={open} />
        {days.map((d) => {
          const ds = list.filter((s) => s.day === d).sort((a, b) => order(a.slot) - order(b.slot));
          if (!ds.length) return null;
          return (
            <section key={d} className="space-y-2">
              <h2 className={`text-[13px] font-semibold ${d === todayKey ? "text-accent" : "text-mute"}`}>{d === todayKey ? "Today" : dayLabel(d)}</h2>
              {ds.map((s) => <SuggestionCard key={`${s.day}${s.slot}${s.title}`} s={s} weekStart={weekStart} />)}
            </section>
          );
        })}
      </div>
    </div>
  );
}
