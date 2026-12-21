import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadScores, type DayScores } from "@/lib/scores";
import { addDays } from "@/lib/macros";

export const BATTLE_KEYS = ["macros", "hydration", "activity", "sleep"] as const;
export type BattleKey = (typeof BATTLE_KEYS)[number];
export const BATTLE_LABEL: Record<BattleKey, string> = { macros: "Macros", hydration: "Water", activity: "Activity", sleep: "Sleep" };

export type Rival = { id: string; display_name: string; username: string; avatar_path: string | null };

type FollowRow = { followee_id: string; share: unknown };
type PersonRow = { id: string; display_name: string; username: string; avatar_path: string | null; public_share: unknown };

/** People who share their scores with you: the only people you can battle. */
export function rivalsFrom(follows: FollowRow[], people: PersonRow[]): Rival[] {
  return people
    .filter((p) => {
      const share = ((follows.find((f) => f.followee_id === p.id)?.share as string[] | null) ?? (p.public_share as string[] | null) ?? []);
      return share.includes("scores");
    })
    .map((p) => ({ id: p.id, display_name: p.display_name, username: p.username, avatar_path: p.avatar_path }))
    .sort((a, b) => a.display_name.localeCompare(b.display_name));
}

export async function battleRivals(supabase: SupabaseClient, userId: string): Promise<Rival[]> {
  const { data: follows } = await supabase.from("follows").select("followee_id, share").eq("follower_id", userId).eq("status", "accepted");
  const ids = (follows ?? []).map((f) => f.followee_id as string);
  if (!ids.length) return [];
  const { data: people } = await supabase.from("profiles").select("id, display_name, username, avatar_path, public_share").in("id", ids);
  return rivalsFrom(follows ?? [], people ?? []);
}

/**
 * A rival's daily scores. Each person is scored against their own targets, so the totals
 * use all of their logs (private meals included) through the admin client, but only after
 * checking they share scores with you. Nothing but the scores leaves this function.
 */
export async function rivalScores(rivals: Rival[], rivalId: string, firstDay: string, n: number, offset: number): Promise<DayScores[] | null> {
  if (!rivals.some((r) => r.id === rivalId)) return null;
  const days = await loadScores(createAdminClient(), rivalId, firstDay, n, offset);
  return days.map((d) => ({ ...d, macros: { ...d.macros, meals: [] }, issues: [], issue_note: null, checkin: null, detail: { ...d.detail, inputs: {}, feelings: {} } }));
}

export function avgOf(days: DayScores[], key: BattleKey): number | null {
  const v = days.map((d) => d.scores[key]).filter((x): x is number => x != null);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

export type Tally = { key: BattleKey; me: number | null; them: number | null; winner: "me" | "them" | "tie" | null };

/** Head to head over the given days: higher average wins each category. Missing data never wins. */
export function tally(mine: DayScores[], theirs: DayScores[]): { rows: Tally[]; me: number; them: number } {
  const rows = BATTLE_KEYS.map((key) => {
    const me = avgOf(mine, key);
    const them = avgOf(theirs, key);
    const winner: Tally["winner"] = me == null && them == null ? null : them == null ? "me" : me == null ? "them" : me === them ? "tie" : me > them ? "me" : "them";
    return { key, me, them, winner };
  });
  return { rows, me: rows.filter((r) => r.winner === "me").length, them: rows.filter((r) => r.winner === "them").length };
}

/** The last 7 full days (yesterday back), so a half-finished today doesn't decide it. */
export function battleWindow(todayKey: string) {
  return { first: addDays(todayKey, -7), n: 7 };
}

export type WeekStats = { start: string; activity: number | null; macros: number | null; sleep: number | null; hydration: number | null; sessions: number; steps: number | null; water_ml: number | null; hit: number; logged: number; protein_pct: number | null; kcal_pct: number | null };

const mean = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null && Number.isFinite(x));
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
};

/** Splits days into weeks (7 days each, oldest first) and averages each. */
export function weeksOf(days: DayScores[]): WeekStats[] {
  const out: WeekStats[] = [];
  for (let i = 0; i + 7 <= days.length; i += 7) {
    const w = days.slice(i, i + 7);
    const logged = w.filter((d) => d.macros.meals.length || d.macros.override || d.macros.totals.kcal > 0);
    out.push({
      start: w[0]!.day,
      activity: mean(w.map((d) => d.scores.activity)),
      macros: mean(w.map((d) => d.scores.macros)),
      sleep: mean(w.map((d) => d.scores.sleep)),
      hydration: mean(w.map((d) => d.scores.hydration)),
      sessions: w.reduce((n, d) => n + d.detail.sessions, 0),
      steps: mean(w.map((d) => d.detail.steps)),
      water_ml: mean(w.map((d) => (d.detail.water_ml > 0 ? d.detail.water_ml : null))),
      hit: w.filter((d) => d.macros.hit).length,
      logged: logged.length,
      protein_pct: mean(logged.map((d) => (d.macros.targets.protein_g ? (100 * d.macros.totals.protein_g) / d.macros.targets.protein_g : null))),
      kcal_pct: mean(logged.map((d) => (d.macros.targets.kcal ? (100 * d.macros.totals.kcal) / d.macros.targets.kcal : null))),
    });
  }
  return out;
}

/** Plain-English pointers from the two of you over the last weeks. Rule-based, so it's instant. */
export function battleTips(mine: WeekStats[], theirs: WeekStats[], name: string, waterGoal: number): string[] {
  const tips: string[] = [];
  const last = mine[mine.length - 1];
  const tl = theirs[theirs.length - 1];
  if (!last || !tl) return tips;
  const first = mine[0]!;
  if (last.logged < 5) tips.push(`You logged food on ${last.logged} of the last 7 days. Days without food logged can't score, so logging even rough meals will lift your macros score.`);
  if (last.protein_pct != null && tl.protein_pct != null && tl.protein_pct - last.protein_pct >= 10)
    tips.push(`${name} averages ${tl.protein_pct}% of their protein target and you ${last.protein_pct}% of yours. A protein-first breakfast or a snack like Greek yoghurt or eggs would close most of the gap.`);
  else if (last.protein_pct != null && last.protein_pct < 85) tips.push(`You're reaching ${last.protein_pct}% of your protein target on average. Add 20 to 30g at the meal where you eat least.`);
  if (last.kcal_pct != null && Math.abs(last.kcal_pct - 100) > 12) tips.push(last.kcal_pct > 100 ? `You're about ${last.kcal_pct - 100}% over your calories on logged days. Look at snacks and drinks first.` : `You're about ${100 - last.kcal_pct}% under your calories on logged days, which can stall training and energy.`);
  if (first.activity != null && last.activity != null && first.activity - last.activity >= 8) tips.push(`Your activity score has slipped from ${first.activity} to ${last.activity} over ${mine.length} weeks. One extra session or a daily walk would turn it round.`);
  if (tl.sessions > last.sessions + 1) tips.push(`${name} fitted in ${tl.sessions} sessions last week to your ${last.sessions}. Plan one more in your week to catch up.`);
  if (last.steps != null && tl.steps != null && tl.steps - last.steps > 1500) tips.push(`${name} walks about ${(tl.steps - last.steps).toLocaleString("en-GB")} more steps a day. A 15-minute walk after lunch is roughly that.`);
  if (last.water_ml != null && last.water_ml < waterGoal * 0.8) tips.push(`You drink about ${(last.water_ml / 1000).toFixed(1)} L of your ${(waterGoal / 1000).toFixed(1)} L. Keep a bottle where you work and use the + button to log it in one tap.`);
  if (last.sleep != null && tl.sleep != null && tl.sleep - last.sleep >= 5) tips.push(`${name}'s sleep score is ${tl.sleep - last.sleep} points higher. A set bedtime and screens off earlier help most.`);
  const leads = (["macros", "activity", "sleep", "hydration"] as const).filter((k) => last[k] != null && (tl[k] == null || last[k]! > tl[k]!));
  if (leads.length) tips.push(`You lead on ${leads.map((k) => BATTLE_LABEL[k].toLowerCase()).join(", ")}. Keep it up.`);
  return tips.slice(0, 5);
}
