import { BottomNav } from "@/components/bottom-nav";
import { createClient } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/profile";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) await ensureProfile(data.user.id, data.user.email, data.user.user_metadata ?? {}).catch(() => {});
  return (
    <>
      <main className="safe-top safe-bottom">{children}</main>
      <BottomNav />
    </>
  );
}
