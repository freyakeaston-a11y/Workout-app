"use server";
import { requireUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Every file under a folder in the photos bucket, including subfolders. */
async function listAll(admin: ReturnType<typeof createAdminClient>, prefix: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await admin.storage.from("photos").list(prefix, { limit: 100, offset });
    if (error || !data?.length) break;
    for (const f of data) {
      if (f.id) out.push(`${prefix}/${f.name}`);
      else out.push(...(await listAll(admin, `${prefix}/${f.name}`)));
    }
    if (data.length < 100) break;
  }
  return out;
}

/**
 * Permanently deletes the signed-in person's account: their photos, then the login itself.
 * Everything else (posts, meals, scores, follows, health data, device links) is removed with it by the database.
 */
export async function deleteMyAccount(confirm: string) {
  if (confirm.trim().toUpperCase() !== "DELETE") return { error: "Type DELETE to confirm." };
  const { user } = await requireUser();
  const admin = createAdminClient();
  const files = await listAll(admin, user.id);
  for (let i = 0; i < files.length; i += 100) await admin.storage.from("photos").remove(files.slice(i, i + 100));
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: `Couldn't delete the account: ${error.message}` };
  return { ok: true };
}
