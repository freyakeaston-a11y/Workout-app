import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { ScheduleEditor } from "@/components/schedule-editor";
import { WeekView, type ScheduleRow } from "@/components/week-view";
import { Avatar } from "@/components/avatar";
import { circle } from "@/lib/feed";
import { viewerClock } from "@/lib/time";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const { who } = await searchParams;
  const { supabase, user } = await requireUser();
  const { weekday, startOfDay } = await viewerClock();
  const { ids } = await circle(supabase, user.id);
  const { data: people } = await supabase.from("profiles").select("id, display_name, username").in("id", ids);
  const target = who && ids.includes(who) ? who : user.id;

  const weekStart = new Date(startOfDay.getTime() - weekday * 86400000);
  const [{ data: rows }, { data: templates }, { data: week }] = await Promise.all([
    supabase.from("schedule_items").select("id, weekday, kind, label, workout_templates(name, color)").eq("user_id", target).order("created_at"),
    supabase.from("workout_templates").select("id, name").eq("user_id", user.id).order("created_at"),
    supabase.from("activities").select("performed_at, type").eq("user_id", target).neq("type", "meal").gte("performed_at", weekStart.toISOString()),
  ]);
  const items: ScheduleRow[] = (rows ?? []).map((r) => ({
    id: r.id,
    weekday: r.weekday,
    kind: r.kind,
    label: r.label,
    template: r.workout_templates as unknown as { name: string; color: string } | null,
  }));
  const done = new Set((week ?? []).map((a) => Math.floor((new Date(a.performed_at).getTime() - weekStart.getTime()) / 86400000)).filter((d) => d >= 0 && d < 7));

  return (
    <div>
      <PageHeader title="This week" />
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-4">
        {(people ?? [])
          .sort((a, b) => (a.id === user.id ? -1 : b.id === user.id ? 1 : 0))
          .map((p) => (
            <Link
              key={p.id}
              href={p.id === user.id ? "/schedule" : `/schedule?who=${p.id}`}
              className={`flex h-11 shrink-0 items-center gap-2 rounded-full pr-4 pl-1.5 text-[14px] font-semibold ${p.id === target ? "bg-ink text-bg" : "bg-raised text-mute"}`}
            >
              <Avatar name={p.display_name} size={30} seed={p.id} />
              {p.id === user.id ? "You" : p.display_name.split(" ")[0]}
            </Link>
          ))}
      </div>
      <div className="px-4">
        {target === user.id ? (
          <ScheduleEditor items={items} today={weekday} done={[...done]} templates={templates ?? []} />
        ) : (
          <WeekView items={items} today={weekday} done={done} />
        )}
      </div>
    </div>
  );
}
