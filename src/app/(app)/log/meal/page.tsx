import { PageHeader } from "@/components/page-header";
import { MealForm } from "@/components/meal-form";
import { viewerClock } from "@/lib/time";
import type { MealSlot } from "@/lib/types";

const SLOTS = ["breakfast", "lunch", "dinner", "snack"];
const HOUR: Record<string, string> = { breakfast: "08:00", lunch: "13:00", dinner: "19:00", snack: "16:00" };

export default async function MealPage({ searchParams }: { searchParams: Promise<{ slot?: string; day?: string }> }) {
  const { slot, day } = await searchParams;
  const s = (SLOTS.includes(slot ?? "") ? slot : "lunch") as MealSlot;
  const { todayKey } = await viewerClock();
  const pastDay = day && /^\d{4}-\d{2}-\d{2}$/.test(day) && day < todayKey ? day : null;
  return (
    <div>
      <PageHeader title="Log food" back={day ? `/food?day=${day}` : "/food"} />
      <MealForm initialSlot={s} initialWhen={pastDay ? `${pastDay}T${HOUR[s]}` : undefined} returnTo={day ? `/food?day=${day}` : "/food"} />
    </div>
  );
}
