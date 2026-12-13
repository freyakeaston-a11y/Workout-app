import Link from "next/link";
import { ChevronRight, Footprints, Moon, Target } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { loadFeed } from "@/lib/feed";
import { signPhotos } from "@/lib/photos";
import { targetsOf } from "@/lib/macros";
import { PageHeader } from "@/components/page-header";
import { ActivityCard } from "@/components/activity-card";
import { ProfileStats } from "@/components/profile-stats";
import { ProfileEditor } from "@/components/profile-editor";
import { PushToggle } from "@/components/push-toggle";
import { SignOut } from "@/components/sign-out";
import { TargetsForm } from "@/components/targets-form";
import { SavedMeals } from "@/components/saved-meals";
import { NewTemplateButton } from "@/components/new-template-button";
import { colorOf } from "@/lib/colors";
import { hoursMinutes, kg } from "@/lib/format";

export const dynamic = "force-dynamic";

function Section({ id, title, hint, children }: { id?: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-2.5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-[18px] font-bold">{title}</h2>
        {hint && <span className="text-[12px] text-mute">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

export default async function MePage() {
  const { supabase, user } = await requireUser();
  const [{ data: p }, feed, { data: templates }, { data: goals }, { data: saved }, { data: health }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    loadFeed(supabase, { userId: user.id, limit: 10 }),
    supabase.from("workout_templates").select("id, name, color, template_exercises(count)").eq("user_id", user.id).order("created_at"),
    supabase.from("exercises").select("id, name, goal_weight_kg, goal_reps, goal_note").eq("user_id", user.id).order("name"),
    supabase.from("saved_meals").select("*").eq("user_id", user.id).order("name"),
    supabase.from("daily_health").select("day, sleep_minutes, sleep_score, deep_minutes, steps").eq("user_id", user.id).order("day", { ascending: false }).limit(1),
  ]);
  const avatar = p?.avatar_path ? (await signPhotos([p.avatar_path])).get(p.avatar_path) ?? null : null;
  const h = health?.[0];

  return (
    <div>
      <PageHeader title="Me" right={<SignOut />} />
      <div className="space-y-8 px-4 pb-8">
        <ProfileEditor name={p?.display_name ?? ""} username={p?.username ?? ""} avatarUrl={avatar} seed={user.id} />
        <ProfileStats supabase={supabase} userId={user.id} showHealth={false} />

        <Section title="Sleep and steps">
          <Link href="/health" className="card flex items-center gap-4 p-4">
            <div className="flex flex-1 gap-5">
              <div>
                <div className="flex items-center gap-1 text-[11px] text-mute"><Moon size={12} className="text-swim" /> Sleep</div>
                <div className="tabular text-[17px] font-semibold">{h?.sleep_minutes ? hoursMinutes(h.sleep_minutes) : "–"}</div>
              </div>
              <div>
                <div className="text-[11px] text-mute">Deep</div>
                <div className="tabular text-[17px] font-semibold">{h?.deep_minutes ? hoursMinutes(h.deep_minutes) : "–"}</div>
              </div>
              <div>
                <div className="flex items-center gap-1 text-[11px] text-mute"><Footprints size={12} className="text-run" /> Steps</div>
                <div className="tabular text-[17px] font-semibold">{h?.steps?.toLocaleString() ?? "–"}</div>
              </div>
            </div>
            <ChevronRight size={20} className="text-mute" />
          </Link>
        </Section>

        <Section id="targets" title="Macro targets" hint="Per day">
          <TargetsForm targets={targetsOf(p)} />
          <Link href="/food" className="flex items-center justify-between px-1 text-[14px] font-semibold">
            Open today&apos;s food <ChevronRight size={18} className="text-mute" />
          </Link>
        </Section>

        <Section id="meals" title="Saved meals" hint="Drop into any day">
          <SavedMeals meals={saved ?? []} />
        </Section>

        <Section id="workouts" title="Workouts" hint="Tap to edit or share">
          <div className="grid grid-cols-2 gap-3">
            {(templates ?? []).map((t) => {
              const count = (t.template_exercises as unknown as { count: number }[])[0]?.count ?? 0;
              return (
                <Link key={t.id} href={`/log/templates/${t.id}`} className="card relative overflow-hidden p-4 active:scale-[0.98]">
                  <span className="absolute inset-y-0 left-0 w-1" style={{ background: colorOf(t.color) }} />
                  <div className="truncate text-[17px] font-semibold">{t.name}</div>
                  <div className="mt-4 text-[12px] text-mute">{count} exercise{count === 1 ? "" : "s"}</div>
                </Link>
              );
            })}
            <NewTemplateButton />
          </div>
        </Section>

        <Section id="goals" title="Exercise goals">
          {(goals ?? []).length === 0 ? (
            <p className="card p-4 text-[14px] text-mute">Add exercises to a workout, then set a goal weight or reps for each.</p>
          ) : (
            <ul className="card divide-y divide-line">
              {(goals ?? []).map((g) => {
                const has = g.goal_weight_kg != null || g.goal_reps != null;
                return (
                  <li key={g.id}>
                    <Link href={`/exercise/${g.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-raised">
                      <span className="min-w-0 flex-1 truncate text-[15px]">{g.name}</span>
                      {has ? (
                        <span className="tabular flex items-center gap-1 text-[13px] font-semibold text-accent">
                          <Target size={13} />
                          {g.goal_weight_kg != null ? kg(Number(g.goal_weight_kg)) : ""}
                          {g.goal_reps != null ? ` × ${g.goal_reps}` : ""}
                        </span>
                      ) : (
                        <span className="text-[13px] text-mute">Set goal</span>
                      )}
                      <ChevronRight size={16} className="text-mute" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section title="Settings">
          <div className="card space-y-3 p-4">
            <PushToggle vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
            <a href="/reset-password" className="block text-[14px] font-semibold text-mute">Change password</a>
          </div>
        </Section>

        <Section title="Your posts">
          {feed.length === 0 && <p className="card p-5 text-center text-mute">Nothing logged yet.</p>}
          <div className="space-y-4">
            {feed.map((item) => <ActivityCard key={item.id} item={item} me={user.id} />)}
          </div>
        </Section>
      </div>
    </div>
  );
}
