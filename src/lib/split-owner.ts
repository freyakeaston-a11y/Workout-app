import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** Only the account that first signed up (the app's owner) is offered the old sessions. */
export async function canImportSplitHistory(userId: string) {
  const { data } = await createAdminClient().from("profiles").select("id").order("created_at").limit(1);
  return data?.[0]?.id === userId;
}

