import type { SupabaseClient } from "@supabase/supabase-js";
import { Footprints, Moon } from "lucide-react";
import { hoursMinutes } from "@/lib/format";

/** Last 7 days at a glance, plus last night's sleep and today's steps. */
export async function ProfileStats({ supabase, userId, showHealth = true }: { supabase: SupabaseClient; userId: string; showHealth?: boolean }) {
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  const [{ data: acts }, { data: health }] = await Promise.all([
    supabase.from("activities").select("type, data").eq("user_id", userId).gte("performed_at", since),
    supabase.from("daily_health").select("day, sleep_minutes, sleep_score, steps").eq("user_id", userId).order("day", { ascending: false }).limit(1),
  ]);
  const list = acts ?? [];
  const workouts = list.filter((a) => a.type === "workout").length;
  const runKm = list.filter((a) => a.type === "run").reduce((n, a) => n + Number((a.data as { distance_km?: number }).distance_km ?? 0), 0);
  const swimM = list
    .filter((a) => a.type === "swim")
    .reduce((n, a) => n + Number((a.data as { pool_length_m?: number }).pool_length_m ?? 0) * Number((a.data as { lengths?: number }).lengths ?? 0), 0);
  const h = health?.[0];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-3">
        {[
          ["Workouts", String(workouts), "var(--color-lift)"],
          ["Run", `${runKm.toFixed(1)} km`, "var(--color-run)"],
          ["Swim", `${Math.round(swimM)} m`, "var(--color-swim)"],
        ].map(([label, value, color]) => (
          <div key={label} className="card p-3">
            <div className="text-[11px] text-mute">{label} · 7 days</div>
            <div className="font-display tabular text-[20px] font-bold" style={{ color }}>{value}</div>
          </div>
        ))}
      </div>
      {showHealth && h && (
        <div className="grid grid-cols-2 gap-3">
          <div className="card flex items-center gap-3 p-3">
            <Moon size={18} className="text-swim" />
            <div>
              <div className="text-[11px] text-mute">Sleep</div>
              <div className="font-display tabular text-[17px] font-semibold">
                {h.sleep_minutes ? hoursMinutes(h.sleep_minutes) : "–"} {h.sleep_score ? <span className="text-[13px] text-mute">· {h.sleep_score}</span> : null}
              </div>
            </div>
          </div>
          <div className="card flex items-center gap-3 p-3">
            <Footprints size={18} className="text-run" />
            <div>
              <div className="text-[11px] text-mute">Steps</div>
              <div className="font-display tabular text-[17px] font-semibold">{h.steps?.toLocaleString() ?? "–"}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
