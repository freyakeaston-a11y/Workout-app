import { PageHeader } from "@/components/page-header";
import { SwimForm } from "@/components/swim-form";
import { requireUser } from "@/lib/supabase/server";
import { startsPrivate } from "@/lib/autopost";

export default async function Page() {
  const { supabase, user } = await requireUser();
  return (
    <div>
      <PageHeader title="Log a swim" back="/log" />
      <SwimForm defaultPrivate={await startsPrivate(supabase, user.id, "activity")} />
    </div>
  );
}
