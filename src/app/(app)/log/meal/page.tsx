import { PageHeader } from "@/components/page-header";
import { MealForm } from "@/components/meal-form";
import type { MealSlot } from "@/lib/types";

const SLOTS = ["breakfast", "lunch", "dinner", "snack"];

export default async function MealPage({ searchParams }: { searchParams: Promise<{ slot?: string }> }) {
  const { slot } = await searchParams;
  const s = (SLOTS.includes(slot ?? "") ? slot : "lunch") as MealSlot;
  return (
    <div>
      <PageHeader title="Log food" back="/log" />
      <MealForm initialSlot={s} />
    </div>
  );
}
