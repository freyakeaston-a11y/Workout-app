import { PageHeader } from "@/components/page-header";
import { RunForm } from "@/components/run-form";
import { requireUser } from "@/lib/supabase/server";
import { startsPrivate } from "@/lib/autopost";

export default async function Page() {
  const { supabase, user } = await requireUser();
  return (
    <div>
      <PageHeader title="Log a run" back="/log" />
      <RunForm defaultPrivate={await startsPrivate(supabase, user.id, "activity")} />
    </div>
  );
}
