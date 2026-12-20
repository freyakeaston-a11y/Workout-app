import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { Avatar } from "@/components/avatar";
import { MarkRead } from "@/components/mark-read";
import { timeAgo } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const { supabase, user } = await requireUser();
  const { data: notes } = await supabase.from("notifications").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(60);
  const actorIds = [...new Set((notes ?? []).map((n) => n.actor_id).filter(Boolean))];
  const { data: actors } = actorIds.length ? await supabase.from("profiles").select("id, display_name").in("id", actorIds) : { data: [] };
  const names = new Map((actors ?? []).map((a) => [a.id, a.display_name]));
  return (
    <div>
      <PageHeader title="Notifications" back="/me" />
      <MarkRead hasUnread={(notes ?? []).some((n) => !n.read)} />
      <ul className="px-4">
        {(notes ?? []).length === 0 && <li className="card p-6 text-center text-mute">Nothing yet. Turn on the bell for friends on the Friends tab.</li>}
        {(notes ?? []).map((n) => (
          <li key={n.id}>
            <Link
              href={n.link ?? (n.activity_id ? `/activity/${n.activity_id}` : n.kind.startsWith("follow") ? "/friends" : "/feed")}
              className={`flex items-center gap-3 rounded-2xl px-2 py-3 active:bg-raised ${n.read ? "" : "bg-accent/5"}`}
            >
              <Avatar name={names.get(n.actor_id) ?? "?"} size={40} seed={n.actor_id ?? ""} />
              <span className="min-w-0 flex-1 text-[15px]">{n.body}</span>
              <span className="shrink-0 text-[12px] text-mute">{timeAgo(n.created_at)}</span>
              {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
