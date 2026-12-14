"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/profile";
import { SPLIT, SPLIT_HISTORY } from "@/lib/split";
import { viewerClock } from "@/lib/time";
import { dayRange } from "@/lib/macros";
import { canImportSplitHistory } from "@/lib/split-owner";

/**
 * Adds the four workouts (skipping any you already have by name) and, if asked, your past sessions.
 * Safe to tap twice: nothing is added twice.
 */
export async function loadFourDaySplit(withHistory: boolean): Promise<{ ok: true; workouts: number; sessions: number } | { error: string }> {
  try {
    const { supabase, user } = await requireUser();
    await ensureProfile(user.id, user.email, user.user_metadata);
    const exIds = new Map<string, string>();
    const exerciseId = async (name: string, group: string) => {
      const { data: found } = await supabase.from("exercises").select("id, muscle_group").eq("user_id", user.id).ilike("name", name).maybeSingle();
      if (found) {
        if (!found.muscle_group) await supabase.from("exercises").update({ muscle_group: group }).eq("id", found.id);
        return found.id as string;
      }
      const { data, error } = await supabase.from("exercises").insert({ user_id: user.id, name, muscle_group: group }).select("id").single();
      if (error) throw new Error(error.message);
      return data.id as string;
    };

    const { data: existing } = await supabase.from("workout_templates").select("id, name").eq("user_id", user.id);
    const templateIds = new Map<string, string>();
    let workouts = 0;
    for (const [pos, day] of SPLIT.entries()) {
      for (const e of day.exercises) exIds.set(e.key, await exerciseId(e.name, e.group));
      const have = (existing ?? []).find((t) => t.name.toLowerCase() === day.name.toLowerCase());
      let tid = have?.id as string | undefined;
      if (tid) {
        await supabase.from("workout_templates").update({ eyebrow: day.eyebrow, position: pos }).eq("id", tid);
      } else {
        tid = (await supabase.from("workout_templates").insert({ user_id: user.id, name: day.name, color: day.color, eyebrow: day.eyebrow, position: pos }).select("id").single()).data?.id;
        if (!tid) throw new Error("Couldn't create the workout");
      }
      templateIds.set(day.key, tid);
      // Fill in the plan: add any of its exercises the workout is missing (keeping ones you added yourself, at the end).
      const { data: current } = await supabase.from("template_exercises").select("id, exercise_id").eq("template_id", tid);
      const extra = (current ?? []).filter((c) => !day.exercises.some((e) => exIds.get(e.key) === c.exercise_id));
      let added = 0;
      for (const [i, e] of day.exercises.entries()) {
        const row = { position: i, target_sets: e.sets, target_reps: e.reps, target_text: e.target, ref_text: e.ref };
        const mine = (current ?? []).find((c) => c.exercise_id === exIds.get(e.key));
        if (mine) await supabase.from("template_exercises").update(row).eq("id", mine.id);
        else {
          const { error } = await supabase.from("template_exercises").insert({ ...row, template_id: tid, exercise_id: exIds.get(e.key)! });
          if (error) throw new Error(error.message);
          added++;
        }
      }
      for (const [j, c] of extra.entries()) await supabase.from("template_exercises").update({ position: day.exercises.length + j }).eq("id", c.id);
      if (!added && have) continue;
      workouts++;
    }

    let sessions = 0;
    if (withHistory && (await canImportSplitHistory(user.id))) {
      const { offset } = await viewerClock();
      const { data: done } = await supabase.from("activities").select("data").eq("user_id", user.id).eq("type", "workout").not("data->>import_id", "is", null);
      const already = new Set((done ?? []).map((d) => (d.data as { import_id?: string }).import_id));
      for (const s of SPLIT_HISTORY) {
        const importId = `split:${s.date}_${s.day}`;
        if (already.has(importId)) continue;
        const day = SPLIT.find((d) => d.key === s.day)!;
        const { data: act, error } = await supabase
          .from("activities")
          .insert({
            user_id: user.id,
            type: "workout",
            title: day.name,
            is_private: true, // old sessions: keep them off friends' feeds
            performed_at: new Date(dayRange(s.date, offset).start.getTime() + 12 * 3600000).toISOString(),
            data: { template_id: templateIds.get(s.day) ?? null, import_id: importId },
          })
          .select("id")
          .single();
        if (error || !act) throw new Error(error?.message ?? "Couldn't import a session");
        const rows = Object.entries(s.ex).flatMap(([key, e]) =>
          e.sets.map(([w, r], i) => ({ activity_id: act.id, user_id: user.id, exercise_id: exIds.get(key)!, set_number: i + 1, reps: r, weight_kg: w, feel: e.feel })),
        );
        const { error: setErr } = await supabase.from("workout_sets").insert(rows.filter((r) => r.exercise_id));
        if (setErr) throw new Error(setErr.message);
        sessions++;
      }
    }
    revalidatePath("/log");
    revalidatePath("/me");
    revalidatePath("/progress");
    return { ok: true, workouts, sessions };
  } catch (err) {
    const m = (err as Error).message;
    return { error: /column .* does not exist|schema cache/i.test(m) ? "Run supabase/migrations/0004_split_muscles.sql in Supabase first (SQL Editor, paste, Run)." : m };
  }
}
