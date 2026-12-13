import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/page-header";
import { CopySharedButton } from "@/components/copy-shared-button";
import { colorOf } from "@/lib/colors";

export const dynamic = "force-dynamic";

export default async function SharedPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  const { data: share } = await supabase.from("template_shares").select("*").eq("id", id).or(`to_user.eq.${user.id},from_user.eq.${user.id}`).maybeSingle();
  if (!share) notFound();
  // The share row proves you were sent it, so read the workout with the server key.
  const admin = createAdminClient();
  const [{ data: t }, { data: rows }, { data: from }] = await Promise.all([
    admin.from("workout_templates").select("name, color").eq("id", share.template_id).maybeSingle(),
    admin.from("template_exercises").select("id, target_sets, target_reps, exercises(name)").eq("template_id", share.template_id).order("position"),
    admin.from("profiles").select("display_name").eq("id", share.from_user).single(),
  ]);
  if (!t) notFound();

  return (
    <div>
      <PageHeader title={t.name} back="/notifications" />
      <div className="space-y-4 px-4 pb-8">
        <p className="text-[15px] text-mute">
          <span className="font-semibold text-ink">{from?.display_name ?? "A friend"}</span> shared this workout with you.
        </p>
        <ul className="card relative divide-y divide-line overflow-hidden">
          <span className="absolute inset-y-0 left-0 w-1" style={{ background: colorOf(t.color) }} />
          {(rows ?? []).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="truncate text-[15px]">{(r.exercises as unknown as { name: string } | null)?.name}</span>
              <span className="tabular shrink-0 text-[13px] text-mute">{r.target_sets} × {r.target_reps}</span>
            </li>
          ))}
        </ul>
        {share.to_user === user.id && <CopySharedButton shareId={share.id} copiedId={share.copied_template_id} />}
        <p className="text-center text-[12px] text-mute">You&apos;ll get your own copy with the same exercises, sets and reps. Weights start blank so you can use your own.</p>
      </div>
    </div>
  );
}
