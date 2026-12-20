import "server-only";
import * as webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

let configured = false;
function configure() {
  if (configured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", pub, priv);
  configured = true;
  return true;
}

type Note = { userIds: string[]; actorId: string | null; activityId?: string; kind: string; body: string; url: string; link?: boolean };

/** Saves in-app notifications and sends a phone push to each recipient's subscribed devices. */
export async function notify({ userIds, actorId, activityId, kind, body, url, link }: Note) {
  const recipients = userIds.filter((id) => id !== actorId);
  if (!recipients.length) return;
  const admin = createAdminClient();
  await admin.from("notifications").insert(
    recipients.map((user_id) => ({ user_id, actor_id: actorId, activity_id: activityId ?? null, kind, body, ...(link ? { link: url } : {}) })),
  );
  if (!configure()) return;
  const { data: subs } = await admin.from("push_subscriptions").select("*").in("user_id", recipients);
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: "Pulse", body, url }),
        );
      } catch (err: unknown) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
      }
    }),
  );
}

/** Followers who turned on the bell for this person. */
export async function notifyFollowers(actorId: string, actorName: string, activityId: string, body: string) {
  const admin = createAdminClient();
  const [{ data }, { data: act }, { data: owner }] = await Promise.all([
    admin.from("follows").select("follower_id, share").eq("followee_id", actorId).eq("status", "accepted").eq("notify", true),
    admin.from("activities").select("type, is_private").eq("id", activityId).maybeSingle(),
    admin.from("profiles").select("public_share").eq("id", actorId).maybeSingle(),
  ]);
  if (act?.is_private) return;
  // Only people allowed to see this kind of post hear about it.
  const t = act?.type as string | undefined;
  const cat = t === "workout" ? "workouts" : t === "meal" || t === "macros" ? "meals" : t === "week" ? "scores" : "activities";
  const pub = (owner?.public_share as string[] | null) ?? ["workouts", "activities", "meals"];
  await notify({
    userIds: (data ?? []).filter((r) => ((r.share as string[] | null) ?? pub).includes(cat)).map((r) => r.follower_id),
    actorId,
    activityId,
    kind: "activity",
    body: `${actorName} ${body}`,
    url: `/activity/${activityId}`,
  });
}
