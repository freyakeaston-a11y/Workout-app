import Link from "next/link";
import { CalendarPlus, ChevronRight, ShoppingCart, Dumbbell, Moon, Sparkles, Target, Utensils } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { signPhotos } from "@/lib/photos";
import { addDays, MAIN_MEALS, mondayOf } from "@/lib/macros";
import { SideMenu } from "@/components/side-menu";
import { CheckinCard } from "@/components/checkin-card";
import { GoalChips } from "@/components/goal-chips";
import { WarningCard } from "@/components/warning-card";
import { ReminderDue } from "@/components/reminder-due";
import { WeekModePicker } from "@/components/week-mode-picker";
import { FEATURES, featureOn } from "@/lib/features";
import { SHARE_KEYS } from "@/lib/privacy";
import { encouragement, warnings } from "@/lib/coach";
import { loadScores } from "@/lib/scores";
import { viewerClock } from "@/lib/time";
import { hoursMinutes } from "@/lib/format";
import { Avatar } from "@/components/avatar";
import { ScoreRow } from "@/components/score-row";
import { WaterTracker } from "@/components/water-tracker";
import { FunPicker } from "@/components/fun-picker";
import { IssueLogger } from "@/components/issue-logger";
import { TYPE_STYLE } from "@/components/activity-card";
import { SlotRow } from "@/components/calendar-bits";
import { loadPlanner } from "@/lib/calendar";
import { loadShopping } from "@/lib/meals";
import { eventDays, kindColor, localTime } from "@/lib/calendar-core";

export const dynamic = "force-dynamic";

const SLOT_LABEL: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };
const clock = (iso: string, offset: number) => new Date(new Date(iso).getTime() - offset * 60000).toISOString().slice(11, 16);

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
  const { data: followees } = followeeIds.length ? await supabase.from("profiles").select("id, display_name, avatar_path, public_share").in("id", followeeIds) : { data: [] };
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
      ? supabase.from("goals").select("id, title, status").eq("user_id", user.id).eq("year", Number(todayKey.slice(0, 4))).eq("month", Number(todayKey.slice(5, 7))).order("position").order("created_at")
      : Promise.resolve({ data: [] as { id: string; title: string; status: string }[] }),
    mine && featureOn(features, "reminders") ? supabase.from("life_reminders").select("*").eq("user_id", user.id).order("next_due") : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);
  const calendarOn = mine && featureOn(features, "calendar");
  const planner = calendarOn
    ? await loadPlanner(supabase, user.id, offset, (await supabase.from("calendar_config").select("settings").eq("user_id", user.id).maybeSingle()).data?.settings).catch(() => null)
    : null;
  const todayEvents = (planner?.events ?? []).filter((e) => eventDays(e, offset).includes(todayKey));
  const todaySlots = (planner?.slots ?? []).filter((s) => s.day === todayKey);
  const nextSlot = todaySlots.length ? null : (planner?.slots ?? []).find((s) => s.day > todayKey) ?? null;
  const socialDays = new Set((planner?.events ?? []).filter((e) => e.kind === "social" || e.kind === "travel").flatMap((e) => eventDays(e, offset)));
  const mealsOn = mine && featureOn(features, "meals");
  // Saturday and Sunday: next week's shopping list floats to the top.
  const shopping = mealsOn && weekday >= 5 ? await loadShopping(supabase, user.id, offset, addDays(monday, 7)).catch(() => null) : null;
  const due = (reminders ?? []).filter((r) => addDays(String(r.next_due), -Number(r.lead_days)) <= todayKey);
  const warns = mine && featureOn(features, "warnings") ? warnings(weekDays.length ? weekDays : [today], (weekDays.length ? weekDays : [today]).length - 1, (me?.warnings_off as string[]) ?? []) : [];
  const avatar = p?.avatar_path ? ((await signPhotos([p.avatar_path])).get(p.avatar_path) ?? null) : null;
  const levelAvatars = await signPhotos(level1.map((x) => x.avatar_path));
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
  const missingMeals = MAIN_MEALS.filter((s) => !meals.some((m) => m.slot === s) && !today.macros.skipped.includes(s));
  const now = Date.now();

  return (
    <div>
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-bg/85 px-4 pt-3 pb-3 backdrop-blur-xl">
        <SideMenu />
        <Avatar name={p?.display_name ?? ""} url={avatar} seed={user.id} size={40} />
        <div className="min-w-0 flex-1">
          <div className="text-[12px] text-mute">{greeting}</div>
          <h1 className="font-display truncate text-[22px] leading-tight font-bold">{firstName || "You"}</h1>
        </div>
        {level1.length > 0 && (
          <div className="flex -space-x-2">
            {level1.slice(0, 3).map((x) => (
              <Link key={x.id} href={viewing === x.id ? "/me" : `/me?as=${x.id}`} aria-label={viewing === x.id ? "Back to you" : `See ${x.display_name}'s day`} className={`rounded-full ring-2 ${viewing === x.id ? "ring-accent" : "ring-bg"}`}>
                <Avatar name={x.display_name} url={x.avatar_path ? levelAvatars.get(x.avatar_path) : null} seed={x.id} size={32} />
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
        <p className="text-[15px] leading-snug text-ink/90">{message}</p>

        {(goals ?? []).length > 0 && (
          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="text-[12px] font-semibold text-mute">This month</span>
              <Link href="/goals" className="text-[12px] font-semibold text-accent">Goals</Link>
            </div>
            <GoalChips goals={(goals ?? []) as { id: string; title: string; status: "open" | "on_track" | "done" }[]} />
          </div>
        )}

        {warns.map((w) => <WarningCard key={w.kind} kind={w.kind} text={w.text} />)}
        {due.map((r) => <ReminderDue key={String(r.id)} id={String(r.id)} title={String(r.title)} due={String(r.next_due)} today={todayKey} />)}

        {checkinOn && !yest.checkin?.done && !yest.paused && (
          <CheckinCard day={yesterday} title="Fill in yesterday" hint="You missed yesterday's check-in. Quick, while you remember." initial={{ fun: yest.detail.fun, energy: yest.checkin?.energy ?? null, anxiety: yest.checkin?.anxiety ?? null, inputs: yest.checkin?.inputs ?? [], outputs: yest.checkin?.outputs ?? [], done: false }} inputOptions={inputOptions} outputOptions={outputOptions} />
        )}

        <section className="card grid grid-cols-3 gap-2 p-4">
          <Link href="/scores?k=sleep" className="block">
            <div className="flex items-center gap-1 text-[11px] text-mute"><Moon size={12} className="text-accent" /> Sleep</div>
            <div className="font-display tabular text-[28px] leading-tight font-bold">{today.detail.sleep_score ?? today.scores.sleep ?? "–"}</div>
            <div className="tabular text-[11px] text-mute">{today.detail.sleep_minutes ? hoursMinutes(today.detail.sleep_minutes) : "no data"}</div>
          </Link>
          <Link href="/health" className="block">
            <div className="text-[11px] text-mute">Readiness</div>
            <div className="font-display tabular text-[28px] leading-tight font-bold">{today.detail.readiness ?? "–"}</div>
            <div className="tabular text-[11px] text-mute">{today.detail.steps != null ? `${today.detail.steps.toLocaleString()} steps` : ""}</div>
          </Link>
          <div>
            <div className="text-[11px] text-mute">Energy</div>
            <div className="font-display tabular text-[28px] leading-tight font-bold">{today.checkin?.energy != null ? ["🪫", "😴", "😐", "⚡", "🚀"][today.checkin.energy - 1] : "–"}</div>
            <div className="text-[11px] text-mute">{today.checkin?.energy != null ? `${today.checkin.energy} of 5` : checkinOn ? "check in below" : ""}</div>
          </div>
        </section>


        <section className="card p-4">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-[15px] font-bold">Today&apos;s plan</h2>
            <Link href="/schedule" className="text-[13px] font-semibold text-accent">Week</Link>
          </div>
          <ul className="space-y-2">
            {todayEvents.map((e, i) => (
              <li key={`e${i}`} className="flex items-center gap-3 text-[14px]">
                <span className="mx-[4px] h-2 w-2 shrink-0 rounded-full" style={{ background: kindColor(e.kind) }} />
                <span className="flex-1 truncate font-semibold">{e.title || "Busy"}</span>
                <span className="tabular text-[12px] text-mute">{e.all_day ? "all day" : `${localTime(e.start_at, offset)}–${localTime(e.end_at, offset)}`}</span>
              </li>
            ))}
            {todaySlots.map((sl) => (
              <li key={sl.start}><SlotRow start={sl.start} label="Time to self" time={`${localTime(sl.start, offset)}–${localTime(sl.end, offset)}`} urgent={sl.urgent} kept={sl.kept} why={sl.why} compact /></li>
            ))}
            {nextSlot && (
              <li>
                <Link href="/calendar" className="flex items-center gap-3 text-[13px] text-mute">
                  <span className={`mx-[4px] h-2 w-2 shrink-0 rounded-full ${nextSlot.urgent ? "bg-[#f59e0b]" : "bg-accent"}`} />
                  <span className="flex-1">Next time to self: {new Date(nextSlot.day + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })} {localTime(nextSlot.start, offset)}{nextSlot.urgent ? " (urgent)" : ""}</span>
                  <ChevronRight size={15} />
                </Link>
              </li>
            )}
            {(todayEvents.length > 0 || todaySlots.length > 0 || nextSlot) && <li className="border-t border-line pt-2" />}
            {(done ?? []).map((a) => {
              const st = TYPE_STYLE[a.type as keyof typeof TYPE_STYLE];
              const Icon = st.icon;
              return (
                <li key={a.id}>
                  <Link href={`/activity/${a.id}`} className="flex items-center gap-3 text-[14px]">
                    <Icon size={16} style={{ color: st.color }} />
                    <span className="flex-1 truncate font-semibold">{a.title}</span>
                    <span className="text-[12px] font-semibold text-accent">Done</span>
                  </Link>
                </li>
              );
            })}
            {plannedWorkouts
              .filter((s) => !(done ?? []).some((a) => a.title.toLowerCase() === ((s.workout_templates as unknown as { name: string } | null)?.name ?? s.label ?? "").toLowerCase()))
              .map((s, i) => {
                const name = (s.workout_templates as unknown as { name: string } | null)?.name ?? s.label ?? s.kind;
                return (
                  <li key={i}>
                    <Link href={s.template_id ? `/log/workout?template=${s.template_id}` : "/log"} className="flex items-center gap-3 text-[14px]">
                      <Dumbbell size={16} className="text-mute" />
                      <span className="flex-1 truncate font-semibold capitalize">{name}</span>
                      <span className="text-[12px] text-mute">Planned · start</span>
                    </Link>
                  </li>
                );
              })}
            {!plannedWorkouts.length && !(done ?? []).length && (
              <li className="text-[14px] text-mute">{rest ? "Rest day." : "No workout planned."}</li>
            )}
            <li className="border-t border-line pt-2" />
            {meals.map((m) => (
              <li key={m.id}>
                <Link href={`/activity/${m.id}`} className="flex items-center gap-3 text-[14px]">
                  <Utensils size={16} className="text-meal" />
                  <span className="w-[72px] shrink-0 text-[12px] text-mute">{SLOT_LABEL[m.slot]}</span>
                  <span className="flex-1 truncate font-semibold">{m.title}</span>
                  <span className="tabular text-[12px] text-mute">{new Date(m.performed_at).getTime() > now ? `Planned ${clock(m.performed_at, offset)}` : `${m.kcal} kcal`}</span>
                </Link>
              </li>
            ))}
            {missingMeals.length > 0 && (
              <li>
                <Link href={mealsOn ? "/meals" : "/food"} className="flex items-center gap-3 rounded-lg bg-meal/10 px-3 py-2.5 text-[14px]">
                  <CalendarPlus size={16} className="text-meal" />
                  <span className="flex-1">{mealsOn ? "Suggest" : "Plan"} {missingMeals.map((s) => SLOT_LABEL[s]!.toLowerCase()).join(", ")}</span>
                  <ChevronRight size={16} className="text-mute" />
                </Link>
              </li>
            )}
          </ul>
          {!plannedWorkouts.length && !(done ?? []).length && !rest && (
            <Link href="/schedule" className="mt-3 flex items-center gap-2 text-[13px] font-semibold text-accent"><Sparkles size={14} /> Plan your week</Link>
          )}
        </section>

        <ScoreRow label="Yesterday" s={yest} editHref={mine ? `/me/day?d=${yesterday}` : undefined} />
        <ScoreRow label="Today" s={today} />

        <section className="card space-y-3 p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[15px] font-bold">Your week</h2>
            <Link href="/schedule" className="text-[13px] font-semibold text-accent">Open</Link>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {Array.from({ length: 7 }, (_, i) => {
              const day = addDays(monday, i);
              const d = scores.find((x) => x.day === day);
              const isToday = day === todayKey;
              return (
                <div key={day} className={`rounded-lg py-1.5 ${isToday ? "bg-accent/15" : "bg-raised/60"}`}>
                  <div className={`text-[11px] font-semibold ${isToday ? "text-accent" : "text-mute"}`}>{"MTWTFSS"[i]}</div>
                  <div className="tabular text-[13px] font-bold">{d && !d.paused ? (d.scores.activity ?? "–") : day > todayKey ? "" : "–"}</div>
                  <div className="mt-0.5 flex justify-center gap-0.5">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: d?.macros.hit ? "var(--color-meal)" : "transparent" }} />
                    {socialDays.has(day) && <span className="h-1.5 w-1.5 rounded-full" style={{ background: kindColor("social") }} />}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-mute">Activity score each day; a gold dot means macros on target{calendarOn ? ", pink means plans" : ""}.</p>
          {mine && <WeekModePicker weekStart={monday} current={modeRow ? { mode: String(modeRow.mode), reasons: (modeRow.reasons as string[]) ?? [], pause_tracking: !!modeRow.pause_tracking, cycle_day: (modeRow.cycle_day as number | null) ?? null } : null} />}
        </section>

        {mine && <WaterTracker logs={water ?? []} goal={Number(p?.water_goal_ml) || 2000} glasses={((p?.glass_sizes as number[] | null) ?? [250, 500])} />}

        {checkinOn ? (
          <CheckinCard day={todayKey} title={hour >= 17 ? "How was today?" : "Check in for today"} initial={{ fun: today.detail.fun, energy: today.checkin?.energy ?? null, anxiety: today.checkin?.anxiety ?? null, inputs: today.checkin?.inputs ?? [], outputs: today.checkin?.outputs ?? [], done: !!today.checkin?.done }} inputOptions={inputOptions} outputOptions={outputOptions} startOpen={hour >= 17} />
        ) : mine && hour < 12 && yest.detail.fun == null && !yest.paused ? (
          <FunPicker day={yesterday} value={null} label="How was yesterday?" />
        ) : mine ? (
          <FunPicker day={todayKey} value={today.detail.fun} label={hour >= 17 ? "How was today?" : "How's today going?"} />
        ) : null}

        {mine && <IssueLogger day={todayKey} today={todayKey} issues={today.issues} note={today.issue_note} paused={today.paused} />}

        {mine && !FEATURES.some((f) => featureOn(features, f.key)) && (
          <Link href="/me/settings#features" className="card flex items-center gap-3 p-4">
            <Sparkles size={18} className="text-accent" />
            <span className="flex-1 text-[14px]"><span className="font-semibold">More, if you want it:</span> daily check-ins, stats, goals, life reminders, calendar and meal planning. All optional.</span>
            <ChevronRight size={18} className="text-mute" />
          </Link>
        )}

        {mine && <div className="grid grid-cols-2 gap-3 pt-2">
          <Link href="/me/saved" className="card flex flex-col gap-2 p-4 active:scale-[0.98]">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/15 text-accent"><Dumbbell size={20} /></span>
            <span className="text-[15px] leading-tight font-bold">Saved Workouts and Meals</span>
          </Link>
          <Link href="/me/targets" className="card flex flex-col gap-2 p-4 active:scale-[0.98]">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-meal/15 text-meal"><Target size={20} /></span>
            <span className="text-[15px] leading-tight font-bold">Targets</span>
          </Link>
        </div>}
      </div>
    </div>
  );
}
