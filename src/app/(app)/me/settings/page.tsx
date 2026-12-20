import Link from "next/link";
import { ChevronRight, HeartPulse, List } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { signPhotos } from "@/lib/photos";
import { PageHeader } from "@/components/page-header";
import { ProfileEditor } from "@/components/profile-editor";
import { PushToggle } from "@/components/push-toggle";
import { SignOut } from "@/components/sign-out";
import { ChangePassword } from "@/components/change-password";
import { PrivacyForm } from "@/components/privacy-form";
import { DeleteAccount } from "@/components/delete-account";
import { DEFAULT_PUBLIC } from "@/lib/privacy";
import { FeaturesForm, OptionsForm } from "@/components/features-form";
import { featureOn } from "@/lib/features";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { supabase, user } = await requireUser();
  const { data: p } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  const avatar = p?.avatar_path ? ((await signPhotos([p.avatar_path])).get(p.avatar_path) ?? null) : null;
  return (
    <div>
      <PageHeader title="Settings" back="/me" right={<Link href="/me/posts" className="flex h-9 items-center gap-1.5 rounded-full bg-raised px-3 text-[13px] font-semibold"><List size={15} /> My posts</Link>} />
      <div className="space-y-8 px-4 pb-8">
        <ProfileEditor name={p?.display_name ?? ""} username={p?.username ?? ""} avatarUrl={avatar} seed={user.id} />

        <section id="features" className="scroll-mt-20 space-y-2.5">
          <h2 className="font-display text-[18px] font-bold">Optional features</h2>
          <FeaturesForm features={(p?.features as Record<string, boolean> | null) ?? {}} warningsOff={(p?.warnings_off as string[] | null) ?? []} />
          {featureOn(p?.features, "calendar") && (
            <Link href="/calendar/settings" className="card flex items-center gap-3 p-4">
              <span className="flex-1 text-[15px] font-semibold">Calendar links and time to self</span>
              <ChevronRight size={18} className="text-mute" />
            </Link>
          )}
          {featureOn(p?.features, "checkin") && <OptionsForm inputs={(p?.input_options as string[] | null) ?? []} outputs={(p?.output_options as string[] | null) ?? []} />}
        </section>

        <section className="space-y-2.5">
          <h2 className="font-display text-[18px] font-bold">Privacy</h2>
          <PrivacyForm publicShare={(p?.public_share as string[] | null) ?? DEFAULT_PUBLIC} autoPost={(p?.auto_post as Record<string, boolean> | null) ?? {}} />
        </section>

        <section className="space-y-2.5">
          <h2 className="font-display text-[18px] font-bold">Account</h2>
          <div className="card divide-y divide-line">
            <div className="p-4"><ChangePassword /></div>
            <div className="p-4"><PushToggle vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} /></div>
            <Link href="/health" className="flex items-center gap-3 p-4">
              <HeartPulse size={18} className="text-accent" />
              <span className="flex-1 text-[15px] font-semibold">Ring or watch (athletedata)</span>
              <ChevronRight size={18} className="text-mute" />
            </Link>
            <div className="p-4"><SignOut /></div>
            <div className="p-4"><DeleteAccount /></div>
          </div>
        </section>
      </div>
    </div>
  );
}
