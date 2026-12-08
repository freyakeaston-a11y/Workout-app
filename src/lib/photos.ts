import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Signs photo paths for display. Only call with paths from rows the viewer was already
 * allowed to read (row level security filtered them), because this uses the service role.
 */
export async function signPhotos(paths: (string | null | undefined)[]) {
  const unique = [...new Set(paths.filter((p): p is string => !!p))];
  const out = new Map<string, string>();
  if (!unique.length) return out;
  const { data } = await createAdminClient().storage.from("photos").createSignedUrls(unique, 60 * 60);
  for (const row of data ?? []) if (row.path && row.signedUrl) out.set(row.path, row.signedUrl);
  return out;
}
