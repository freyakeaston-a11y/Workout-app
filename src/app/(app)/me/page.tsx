import Link from "next/link";
import { ChevronRight, ShoppingCart, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { signPhotos } from "@/lib/photos";
import { addDays, mondayOf } from "@/lib/macros";
import { SideMenu } from "@/components/side-menu";
import { CheckinCard } from "@/components/checkin-card";
import { GoalChips } from "@/components/goal-chips";
import { WarningCard } from "@/components/warning-card";
import { ReminderDue } from "@/components/reminder-due";
import { FEATURES, featureOn } from "@/lib/features";
import { SHARE_KEYS } from "@/lib/privacy";
import { encouragement, warnings } from "@/lib/coach";
import { loadScores } from "@/lib/scores";
import { viewerClock } from "@/lib/time";
import { Avatar } from "@/components/avatar";
import { WaterTracker } from "@/components/water-tracker";
import { DailyInputs, FeelingsCard } from "@/components/daily-inputs";
import { FunPicker } from "@/components/fun-picker";
import { IssueLogger } from "@/components/issue-logger";
import { DayPlanBox, TodayScoresBox, type PlanLine } from "@/components/me-boxes";
import { loadPlanner } from "@/lib/calendar";
import { loadShopping } from "@/lib/meals";
import { eventDays, localTime } from "@/lib/calendar-core";

export const dynamic = "force-dynamic";

const SLOT_LABEL: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };

export default async function MePage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const sp = await searchParams;
  const [{ supabase, user }, { todayKey, weekday, offset, startOfDay }] = await Promise.all([requireUser(), viewerClock()]);
  const yesterday = addDays(todayKey, -1);
  const monday = mondayOf(todayKey);
  const first = monday < yesterday ? monday : yesterday;
  const span = Math.round((new Date(todayKey + "T12:00:00Z").getTime() - new Date(first + "T12:00:00Z").getTime()) / 86400000) + 1;

  // Level 1 people (they share everything with you) can be viewed as they see themselves.
  const [{ data: myFollows }, { data: me }] = await Promise.all([
    supabase.from("follows").select("followee_id, share").eq("follower_id", user.id),
    supabase.from("profiles").select("*").eq("id", user.id).single(),
  ]);
  const followeeIds = (myFollows ?? []).map((f) => f.followee_id);
  const { data: followees } = followeeIds.length ? await supabase.from("profiles").select("id, display_name, username, avatar_path, public_share").in("id", followeeIds) : { data: [] };
  const level1 = (followees ?? []).filter((fp) => {
    const share = ((myFollows ?? []).find((f) => f.followee_id === fp.id)?.share as string[] | null) ?? (fp.public_share as string[] | null) ?? [];
    return SHARE_KEYS.every((k) => share.includes(k.key));
  });
  const viewing = sp.as && level1.some((x) => x.id === sp.as) ? sp.as : null;
  const uid = viewing ?? user.id;
  const mine = !viewing;

  const [{ data: other }, scores, { data: plans }, { data: done }, { data: water }, { data: modeRow }] = await Promise.all([
    viewing ? supabase.from("profiles").select("*").eq("id", viewing).single() : Promise.resolve({ data: null }),
    loadScores(supabase, uid, first, span, offset),
    supabase.from("schedule_items").select("kind, label, day, template_id, workout_templates(name)").eq("user_id", uid).eq("weekday", weekday).or(`day.is.null,day.eq.${todayKey}`),
    supabase.from("activities").select("id, type, title, performed_at").eq("user_id", uid).in("type", ["workout", "run", "swim", "activity"]).gte("performed_at", startOfDay.toISOString()).order("performed_at"),
    mine ? supabase.from("water_logs").select("id, ml").eq("user_id", user.id).gte("at", startOfDay.toISOString()).order("at") : Promise.resolve({ data: [] as { id: string; ml: number }[] }),
    supabase.from("week_modes").select("*").eq("user_id", uid).eq("week_start", monday).maybeSingle(),
  ]);
  const p = viewing ? other : me;
  const features = me?.features;
  const yest = scores[scores.length - 2]!;
  const today = scores[scores.length - 1]!;
  const weekDays = scores.filter((d) => d.day >= monday);
  const [{ data: goals }, { data: reminders }] = await Promise.all([
    mine && featureOn(features, "goals")
      ? supabase.from("goals").select("id, title, status, parent_id, month").eq("user_id", user.id).eq("year", Number(todayKey.slice(0, 4))).order("position").order("created_at")
      : Promise.resolve({ data: [] as { id: string; title: string; status: string; parent_id: string | null }[] }),
    mine && featureOn(features, "reminders") ? supabase.from("life_reminders").select("*").eq("user_id", user.id).order("next_due") : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);
  const calendarOn = mine && featureOn(features, "calendar");
  const planner = calendarOn
    ? await loadPlanner(supabase, user.id, offset, (await supabase.from("calendar_config").select("settings").eq("user_id", user.id).maybeSingle()).data?.settings).catch(() => null)
    : null;
  const todayEvents = (planner?.events ?? []).filter((e) => eventDays(e, offset).includes(todayKey));
  const todaySlots = (planner?.slots ?? []).filter((s) => s.day === todayKey);
  const mealsOn = mine && featureOn(features, "meals");
  // Saturday and Sunday: next week's shopping list floats to the top.
  const shopping = mealsOn && weekday >= 5 ? await loadShopping(supabase, user.id, offset, addDays(monday, 7)).catch(() => null) : null;
  const due = (reminders ?? []).filter((r) => addDays(String(r.next_due), -Number(r.lead_days)) <= todayKey);
  const warns = mine && featureOn(features, "warnings") ? warnings(weekDays.length ? weekDays : [today], (weekDays.length ? weekDays : [today]).length - 1, (me?.warnings_off as string[]) ?? []) : [];
  const avatar = p?.avatar_path ? ((await signPhotos([p.avatar_path])).get(p.avatar_path) ?? null) : null;
  const followAvatars = await signPhotos((followees ?? []).map((x) => x.avatar_path));
  const checkinOn = mine && featureOn(features, "checkin");
  const inputOptions = (me?.input_options as string[] | null) ?? [];
  const outputOptions = (me?.output_options as string[] | null) ?? [];
  const hour = new Date(Date.now() - offset * 60000).getUTCHours();
  const firstName = (p?.display_name ?? "").split(" ")[0];
  const greeting = viewing ? "Viewing" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const message = encouragement(today, yest, hour, (modeRow?.mode as string | undefined) ?? null);

  const plannedWorkouts = (plans ?? []).filter((s) => s.kind !== "rest");
  const rest = (plans ?? []).some((s) => s.kind === "rest");
  const meals = today.macros.meals;
  const now = Date.now();

  const month = Number(todayKey.slice(5, 7));
  const allGoals = (goals ?? []) as { id: string; title: string; status: "open" | "on_track" | "done"; parent_id: string | null; month?: number | null }[];
  const monthGoals = allGoals
    .filter((g) => g.month === month)
    .map((g) => ({ id: g.id, title: g.title, status: g.status, tag: allGoals.find((x) => x.id === g.parent_id)?.title ?? null }));

  // Plan box: each meal is eaten, planned, suggested or not planned yet; workout is done, planned or rest.
  const { data: todaySugg } = mine && mealsOn ? await supabase.from("meal_suggestions").select("slot, title, kind").eq("user_id", user.id).eq("day", todayKey).eq("status", "suggested") : { data: [] as { slot: string; title: string; kind: string }[] };
  const mealLine = (slot: "breakfast" | "lunch" | "dinner"): PlanLine => {
    const m = meals.filter((x) => x.slot === slot);
    if (m.length) return { label: SLOT_LABEL[slot]!, title: m.map((x) => x.title).join(", "), state: m.every((x) => new Date(x.performed_at).getTime() <= now) ? "done" : "planned" };
    if (today.macros.skipped.includes(slot)) return { label: SLOT_LABEL[slot]!, title: "Skipped", state: "none" };
    const sg = (todaySugg ?? []).find((x) => x.slot === slot);
    if (sg) return { label: SLOT_LABEL[slot]!, title: sg.title, state: sg.kind === "out" ? "out" : "suggested" };
    return { label: SLOT_LABEL[slot]!, title: null, state: "none" };
  };
  const workoutName = (s: { workout_templates: unknown; label: string | null; kind: string }) => (s.workout_templates as { name: string } | null)?.name ?? s.label ?? s.kind;
  const doneTitles = (done ?? []).map((a) => a.title);
  const pendingPlans = plannedWorkouts.filter((s) => !doneTitles.some((t) => t.toLowerCase() === workoutName(s).toLowerCase()));
  const workoutLine: PlanLine = doneTitles.length
    ? { label: "Workout", title: doneTitles.join(", "), state: "done" }
    : pendingPlans.length
      ? { label: "Workout", title: pendingPlans.map(workoutName).join(", "), state: "planned" }
      : { label: "Workout", title: rest ? "Rest day" : null, state: "none" };
  const planExtra = [
    todayEvents.length ? `${todayEvents.length} in your calendar` : null,
    todaySlots[0] ? `Time to self ${localTime(todaySlots[0].start, offset)}` : null,
  ].filter(Boolean).join(" · ") || null;

  return (
    <div>
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-bg/85 px-4 pt-3 pb-3 backdrop-blur-xl">
        <SideMenu />
        <Link href={viewing ? `/u/${(followees ?? []).find((x) => x.id === viewing)?.username ?? ""}` : "/me/posts"} className="flex min-w-0 flex-1 items-center gap-2.5">
          <Avatar name={p?.display_name ?? ""} url={avatar} seed={uid} size={42} />
          <div className="min-w-0">
            <div className="text-[12px] text-mute">{greeting}</div>
            <h1 className="font-display truncate text-[21px] leading-tight font-bold">{firstName || "You"}</h1>
          </div>
        </Link>
        {(followees ?? []).length > 0 && (
          <div className="flex -space-x-2">
            {(followees ?? []).slice(0, 4).map((x) => (
              <Link key={x.id} href={`/u/${x.username}`} aria-label={`${x.display_name}'s profile`} className={`rounded-full ring-2 ${viewing === x.id ? "ring-accent" : "ring-bg"}`}>
                <Avatar name={x.display_name} url={x.avatar_path ? followAvatars.get(x.avatar_path) : null} seed={x.id} size={32} />
              </Link>
            ))}
          </div>
        )}
      </header>

      <div className="space-y-4 px-4 pb-8">
        {viewing && (
          <Link href="/me" className="flex items-center justify-between rounded-xl bg-accent/12 px-3.5 py-2.5 text-[13px] font-semibold text-accent">
            You&apos;re seeing {p?.display_name?.split(" ")[0]}&apos;s day as they see it <span>Back to you</span>
          </Link>
        )}

        <p className="text-[15px] leading-snug text-ink/90">{message}</p>

        {monthGoals.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="text-[12px] font-semibold text-mute">This month</span>
              <Link href="/goals" className="text-[12px] font-semibold text-accent">Goals</Link>
            </div>
            <GoalChips goals={monthGoals} />
          </div>
        )}

        {shopping && (
          <Link href="/shopping?w=next" className="card block space-y-1.5 border-meal/40 p-4">
            <div className="flex items-center gap-2">
              <ShoppingCart size={18} className="text-meal" />
              <span className="flex-1 text-[15px] font-bold">Shopping for next week</span>
              <span className="tabular text-[13px] font-semibold text-meal">{shopping.left} to get</span>
              <ChevronRight size={16} className="text-mute" />
            </div>
            <p className="truncate text-[13px] text-mute">
              {[...shopping.fromMeals, ...shopping.manual, ...shopping.staples].filter((i) => !i.checked).slice(0, 5).map((i) => i.name).join(", ") || "All done."}
              {shopping.plannedCount === 0 ? " · plan next week's meals to add ingredients" : ""}
            </p>
          </Link>
        )}
        {warns.map((w) => <WarningCard key={w.kind} kind={w.kind} text={w.text} />)}
        {due.map((r) => <ReminderDue key={String(r.id)} id={String(r.id)} title={String(r.title)} due={String(r.next_due)} today={todayKey} />)}

        <div className="grid grid-cols-2 gap-3">
          <TodayScoresBox s={{ sleep: today.detail.sleep_score ?? today.scores.sleep, macros: today.scores.macros, activity: today.scores.activity, hydration: today.scores.hydration, readiness: today.detail.readiness, paused: today.paused }} />
          <DayPlanBox lines={[mealLine("breakfast"), mealLine("lunch"), mealLine("dinner"), workoutLine]} extra={planExtra} />
        </div>

        {mine && (
          <>
            <h2 className="pt-2 text-[13px] font-bold tracking-wide text-mute uppercase">Your inputs</h2>
            {checkinOn && !yest.checkin?.done && !yest.paused && (
              <CheckinCard day={yesterday} title="Fill in yesterday" hint="You missed yesterday's check-in. Quick, while you remember." initial={{ fun: yest.detail.fun, energy: yest.checkin?.energy ?? null, anxiety: yest.checkin?.anxiety ?? null, inputs: yest.checkin?.inputs ?? [], outputs: yest.checkin?.outputs ?? [], done: false }} inputOptions={inputOptions} outputOptions={outputOptions} />
            )}
            <WaterTracker logs={water ?? []} goal={Number(p?.water_goal_ml) || 2000} glasses={((p?.glass_sizes as number[] | null) ?? [250, 500])} />
            <DailyInputs key={todayKey} day={todayKey} steps={today.detail.steps} stepsFrom={today.detail.steps_from} values={today.detail.inputs} />
            <FeelingsCard key={`f${todayKey}`} day={todayKey} values={today.detail.feelings} />
            {checkinOn ? (
              <CheckinCard day={todayKey} title={hour >= 17 ? "How was today?" : "How are you feeling?"} initial={{ fun: today.detail.fun, energy: today.checkin?.energy ?? null, anxiety: today.checkin?.anxiety ?? null, inputs: today.checkin?.inputs ?? [], outputs: today.checkin?.outputs ?? [], done: !!today.checkin?.done }} inputOptions={inputOptions} outputOptions={outputOptions} startOpen={hour >= 17} />
            ) : hour < 12 && yest.detail.fun == null && !yest.paused ? (
              <FunPicker day={yesterday} value={null} label="How was yesterday?" />
            ) : (
              <FunPicker day={todayKey} value={today.detail.fun} label={hour >= 17 ? "How was today?" : "How's today going?"} />
            )}
            <IssueLogger day={todayKey} today={todayKey} issues={today.issues} note={today.issue_note} paused={today.paused} />
            <Link href={`/me/day?d=${yesterday}`} className="block text-center text-[13px] font-semibold text-accent">Change an earlier day</Link>
          </>
        )}

        {mine && !FEATURES.some((f) => featureOn(features, f.key)) && (
          <Link href="/me/settings#features" className="card flex items-center gap-3 p-4">
            <Sparkles size={18} className="text-accent" />
            <span className="flex-1 text-[14px]"><span className="font-semibold">More, if you want it:</span> daily check-ins, stats, goals, life reminders, calendar and meal planning. All optional.</span>
            <ChevronRight size={18} className="text-mute" />
          </Link>
        )}
      </div>
    </div>
  );
}
