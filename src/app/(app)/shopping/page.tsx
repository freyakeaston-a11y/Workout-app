import Link from "next/link";
import { Settings } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays, mondayOf } from "@/lib/macros";
import { loadShopping } from "@/lib/meals";
import { SideMenu } from "@/components/side-menu";
import { ShoppingList } from "@/components/meals-bits";

export const dynamic = "force-dynamic";
const fmt = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function ShoppingPage({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const sp = await searchParams;
  const [{ supabase, user }, { todayKey, weekday, offset }] = await Promise.all([requireUser(), viewerClock()]);
  const next = sp.w ? sp.w === "next" : weekday >= 5;
  const weekStart = addDays(mondayOf(todayKey), next ? 7 : 0);
  const shop = await loadShopping(supabase, user.id, offset, weekStart);
  return (
    <div>
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-bg/85 px-4 pt-3 pb-3 backdrop-blur-xl">
        <SideMenu />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[26px] leading-tight font-bold">Shopping</h1>
          <div className="text-[12px] text-mute">Week of {fmt(weekStart)} · {shop.left} to get</div>
        </div>
        <Link href="/meals/settings" aria-label="Edit check we have list" className="flex h-10 w-10 items-center justify-center rounded-full bg-raised"><Settings size={18} /></Link>
      </header>
      <div className="space-y-4 px-4 pb-8">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-raised p-1 text-center text-[13px] font-semibold">
          <Link href="/shopping?w=this" className={`rounded-lg py-2 ${!next ? "bg-card text-ink" : "text-mute"}`}>This week</Link>
          <Link href="/shopping?w=next" className={`rounded-lg py-2 ${next ? "bg-card text-ink" : "text-mute"}`}>Next week</Link>
        </div>
        {shop.noIngredients.length > 0 && (
          <p className="text-[12px] text-mute">No ingredients saved for: {shop.noIngredients.join(", ")}. Add them in Saved Workouts and Meals.</p>
        )}
        {shop.plannedCount === 0 && <Link href={`/meals?w=${next ? "next" : "this"}`} className="block text-[13px] font-semibold text-accent">Plan this week&apos;s meals first →</Link>}
        <ShoppingList weekStart={weekStart} fromMeals={shop.fromMeals} manual={shop.manual} staples={shop.staples} />
      </div>
    </div>
  );
}
