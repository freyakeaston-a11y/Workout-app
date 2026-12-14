import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { autoPosts, type AutoPostKey } from "@/lib/privacy";

/** Whether new entries of this kind should start as "Only me" (the person turned auto-posting off). */
export async function startsPrivate(supabase: SupabaseClient, userId: string, key: AutoPostKey) {
  const { data } = await supabase.from("profiles").select("auto_post").eq("id", userId).maybeSingle();
  return !autoPosts(data?.auto_post, key);
}
