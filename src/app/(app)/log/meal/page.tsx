import { PageHeader } from "@/components/page-header";
import { MealForm } from "@/components/meal-form";
import { viewerClock } from "@/lib/time";
import { requireUser } from "@/lib/supabase/server";
import { startsPrivate } from "@/lib/autopost";
import { friendsOf } from "@/lib/friends";
import type { MealSlot } from "@/lib/types";

const SLOTS = ["breakfast", "lunch", "dinner", "snack"];
const HOUR: Record<string, string> = { breakfast: "08:00", lunch: "13:00", dinner: "19:00", snack: "16:00" };

export default async function MealPage({ searchParams }: { searchParams: Promise<{ slot?: string; day?: string; title?: string }> }) {
  const { slot, day, title } = await searchParams;
  const s = (SLOTS.includes(slot ?? "") ? slot : "lunch") as MealSlot;
  const [{ todayKey }, { supabase, user }] = await Promise.all([viewerClock(), requireUser()]);
  const friendsP = friendsOf(supabase, user.id);
  const { data: saved } = await supabase.from("saved_meals").select("*").eq("user_id", user.id).is("archived_at", null).order("name");
  const otherDay = day && /^\d{4}-\d{2}-\d{2}$/.test(day) && day !== todayKey ? day : null;
  return (
    <div>
      <PageHeader title="Log food" back={day ? `/food?day=${day}` : "/food"} />
      <MealForm initialSlot={s} initialTitle={title?.slice(0, 80)} initialWhen={otherDay ? `${otherDay}T${HOUR[s]}` : undefined} saved={saved ?? []} friends={await friendsP} returnTo={day ? `/food?day=${day}` : "/food"} defaultPrivate={await startsPrivate(supabase, user.id, "meal")} />
    </div>
  );
}
