import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { EditActivity } from "@/components/edit-activity";

export const dynamic = "force-dynamic";

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  const [{ data: a }, { data: sets }] = await Promise.all([
    supabase.from("activities").select("*").eq("id", id).eq("user_id", user.id).maybeSingle(),
    supabase.from("workout_sets").select("exercise_id, set_number, reps, weight_kg, feel, exercises(name)").eq("activity_id", id).order("set_number"),
  ]);
  if (!a || !["workout", "meal", "run", "swim"].includes(a.type)) notFound();
  return (
    <div>
      <PageHeader title="Edit" back={`/activity/${id}`} />
      <EditActivity
        activity={{ id: a.id, type: a.type, title: a.title, notes: a.notes ?? "", performed_at: a.performed_at, data: a.data }}
        sets={(sets ?? []).map((s) => ({ exercise_id: s.exercise_id, name: (s.exercises as unknown as { name: string } | null)?.name ?? "Exercise", reps: s.reps, weight_kg: Number(s.weight_kg), feel: s.feel }))}
      />
    </div>
  );
}
