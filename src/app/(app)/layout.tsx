import { after } from "next/server";
import { BottomNav } from "@/components/bottom-nav";
import { currentUser } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/profile";
import { housekeeping } from "@/lib/macros";
import { viewerClock } from "@/lib/time";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [{ user }, { offset }] = await Promise.all([currentUser(), viewerClock()]);
  if (user) {
    await ensureProfile(user.id, user.email, user.user_metadata).catch(() => {});
    // After the page is sent: keep the time zone current and post last week's macro summary.
    after(() => housekeeping(user.id, offset).catch(console.error));
  }
  return (
    <>
      <main className="safe-top safe-bottom">{children}</main>
      <BottomNav />
    </>
  );
}
