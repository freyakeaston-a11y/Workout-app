import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** Accounts made before the database was set up have no profile row; create it so posts can be saved. */
// Remember who already has a profile so each tap doesn't re-check the database.
const known = new Set<string>();

export async function ensureProfile(userId: string, email: string | undefined, meta: Record<string, unknown>) {
  if (known.has(userId)) return;
  const admin = createAdminClient();
  const { data, error } = await admin.from("profiles").select("id").eq("id", userId).maybeSingle();
  if (error) throw error;
  if (data) {
    known.add(userId);
    return;
  }
  const base = String(meta.username || email?.split("@")[0] || "user").toLowerCase().replace(/[^a-z0-9_.]/g, "").padEnd(3, "0").slice(0, 18);
  const username = `${base}${Math.floor(Math.random() * 900 + 100)}`;
  const { error: insErr } = await admin.from("profiles").insert({ id: userId, username, display_name: String(meta.display_name || base) });
  if (insErr) throw insErr;
  known.add(userId);
}
