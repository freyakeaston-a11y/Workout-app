import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Signs photo paths for display. Only call with paths from rows the viewer was already
 * allowed to read (row level security filtered them), because this uses the service role.
 */
// Reuse a signed link for a while: the same link lets the phone keep the photo cached between screens.
const signed = new Map<string, { url: string; until: number }>();
const TTL_S = 6 * 60 * 60;

export async function signPhotos(paths: (string | null | undefined)[]) {
  const unique = [...new Set(paths.filter((p): p is string => !!p))];
  const out = new Map<string, string>();
  const now = Date.now();
  const missing: string[] = [];
  for (const p of unique) {
    const hit = signed.get(p);
    if (hit && hit.until > now) out.set(p, hit.url);
    else missing.push(p);
  }
  if (!missing.length) return out;
  const { data } = await createAdminClient().storage.from("photos").createSignedUrls(missing, TTL_S);
  for (const row of data ?? []) {
    if (!row.path || !row.signedUrl) continue;
    out.set(row.path, row.signedUrl);
    signed.set(row.path, { url: row.signedUrl, until: now + (TTL_S - 3600) * 1000 });
  }
  return out;
}
