import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { viewerClock } from "@/lib/time";
import { addDays, loadDays } from "@/lib/macros";
import { PageHeader } from "@/components/page-header";
import { MacrosWidget, type MacroDay } from "@/components/macros-widget";
import { SaveMealButton } from "@/components/hub-bits";
import { Bars, shortDay } from "@/components/charts";

export const dynamic = "force-dynamic";

const SLOTS = [
  { key: "breakfast", label: "Breakfast", href: "/log/meal?slot=breakfast" },
  { key: "lunch", label: "Lunch", href: "/log/meal?slot=lunch" },
  { key: "dinner", label: "Dinner", href: "/log/meal?slot=dinner" },
  { key: "snack", label: "Snack", href: "/log/meal?slot=snack" },
  { key: "coffee", label: "Coffee", href: "/log/meal?slot=snack&title=Coffee" },
];

/** Meals: log one, today's macros, the last four weeks, and saving meals you already ate. */
export default async function MealsHub() {
  const [{ supabase, user }, { todayKey, offset }] = await Promise.all([requireUser(), viewerClock()]);
  const first = addDays(todayKey, -27);
  const [days, { data: saved }] = await Promise.all([
    loadDays(supabase, user.id, first, 28, offset),
    supabase.from("saved_meals").select("name").eq("user_id", user.id).is("archived_at", null),
  ]);
  const savedNames = new Set((saved ?? []).map((s) => s.name.toLowerCase()));
  const last14 = days.slice(-14);
  const targets = days[days.length - 1]!.targets;
  const macroDays: MacroDay[] = last14.map((d) => ({ day: d.day, totals: d.totals, targets: d.targets, meals: d.meals.map((m) => m.title), hit: d.hit, logged: d.meals.length > 0 || !!d.override }));
  const logged = days.filter((d) => d.meals.length || d.override);
  const allMeals = days.flatMap((d) => d.meals.map((m) => ({ ...m, day: d.day })));

  // Most eaten in four weeks, by name.
  const counts = new Map<string, { title: string; n: number; id: string; kcal: number; protein: number }>();
  for (const m of allMeals) {
    const k = m.title.trim().toLowerCase();
    const c = counts.get(k);
    counts.set(k, c ? { ...c, n: c.n + 1, id: m.id } : { title: m.title, n: 1, id: m.id, kcal: m.kcal, protein: m.protein_g });
  }
  const top = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 6);
  const recent = [...allMeals].sort((a, b) => b.performed_at.localeCompare(a.performed_at)).slice(0, 10);
  const bySlot = (["breakfast", "lunch", "dinner", "snack"] as const).map((slot) => {
    const ms = allMeals.filter((m) => m.slot === slot);
    const daysWith = new Set(ms.map((m) => m.day)).size;
    return { slot, kcal: daysWith ? Math.round(ms.reduce((n, m) => n + m.kcal, 0) / daysWith) : null, protein: daysWith ? Math.round(ms.reduce((n, m) => n + m.protein_g, 0) / daysWith) : null };
  });
  const hitDays = days.slice(-7).filter((d) => d.hit).length;
  const proteinDays = logged.filter((d) => d.targets.protein_g && d.totals.protein_g >= d.targets.protein_g * 0.9).length;

  return (
    <div>
      <PageHeader title="Meals" back="/me" />
      <div className="space-y-4 px-4 pb-10">
        <div className="grid grid-cols-5 gap-1.5">
          {SLOTS.map((s) => (
            <Link key={s.key} href={s.href} className="card flex h-14 items-center justify-center px-1 text-[12px] font-semibold active:scale-[0.97]">{s.label}</Link>
          ))}
        </div>

        <MacrosWidget key={todayKey} days={macroDays} today={todayKey} />

        <form action="/log/meal" className="card grid grid-cols-2 gap-2 p-4">
          <div className="col-span-2 text-[15px] font-bold">Forgot to log something?</div>
          <label className="text-[12px] text-mute">Day<input type="date" name="day" max={todayKey} defaultValue={addDays(todayKey, -1)} className="field mt-1" /></label>
          <label className="text-[12px] text-mute">Meal
            <select name="slot" className="field mt-1" defaultValue="dinner">
              <option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="dinner">Dinner</option><option value="snack">Snack</option>
            </select>
          </label>
          <button className="btn btn-primary col-span-2">Log it</button>
        </form>

        <section className="card space-y-4 p-4">
          <h2 className="font-display text-[19px] font-bold">Last two weeks</h2>
          <div>
            <div className="mb-1 text-[12px] font-semibold text-mute">Calories</div>
            <Bars values={last14.map((d) => (d.meals.length || d.override ? d.totals.kcal : null))} labels={last14.map((d) => shortDay(d.day))} color="var(--color-meal)" goal={targets.kcal} highlightLast />
          </div>
          <div>
            <div className="mb-1 text-[12px] font-semibold text-mute">Protein</div>
            <Bars values={last14.map((d) => (d.meals.length || d.override ? d.totals.protein_g : null))} labels={last14.map((d) => shortDay(d.day))} color="var(--color-run)" goal={targets.protein_g} unit="g" highlightLast />
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Tile value={`${hitDays}/7`} label="Days on target" />
            <Tile value={`${logged.length}/28`} label="Days logged" />
            <Tile value={targets.protein_g ? `${proteinDays}/${logged.length || 0}` : "–"} label="Protein days" />
          </div>
        </section>

        <section className="card p-4">
          <h2 className="text-[15px] font-bold">An average day, by meal</h2>
          <table className="mt-2 w-full text-[13px]">
            <thead><tr className="text-[11px] text-mute"><th className="py-1 text-left font-semibold">Meal</th><th className="text-right font-semibold">kcal</th><th className="text-right font-semibold">Protein</th></tr></thead>
            <tbody>
              {bySlot.map((s) => (
                <tr key={s.slot} className="border-t border-line">
                  <td className="py-1.5 capitalize">{s.slot}</td>
                  <td className="tabular text-right">{s.kcal ?? "–"}</td>
                  <td className="tabular text-right">{s.protein != null ? `${s.protein}g` : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {top.length > 0 && (
          <section className="card p-4">
            <h2 className="text-[15px] font-bold">What you eat most</h2>
            <ul className="mt-1 divide-y divide-line">
              {top.map((m) => (
                <li key={m.title} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{m.title}</span>
                  <span className="tabular text-[12px] text-mute">{m.n}× · {m.kcal} kcal</span>
                  <SaveMealButton id={m.id} saved={savedNames.has(m.title.toLowerCase())} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {recent.length > 0 && (
          <section className="card p-4">
            <h2 className="text-[15px] font-bold">Recent meals</h2>
            <p className="text-[12px] text-mute">Save any of them to your meals for one-tap logging.</p>
            <ul className="mt-1 divide-y divide-line">
              {recent.map((m) => (
                <li key={m.id} className="flex items-center gap-2 py-2">
                  <Link href={`/activity/${m.id}`} className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{m.title}</span>
                    <span className="block text-[11px] text-mute capitalize">{shortDate(m.day, todayKey)} · {m.slot} · {m.kcal} kcal</span>
                  </Link>
                  <SaveMealButton id={m.id} saved={savedNames.has(m.title.toLowerCase())} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <Link href="/stats#food" className="flex items-center justify-between bg-raised px-3 py-2.5 text-[13px] font-semibold">Food analytics in Stats <ChevronRight size={15} /></Link>
      </div>
    </div>
  );
}

function shortDate(day: string, today: string) {
  if (day === today) return "today";
  if (day === addDays(today, -1)) return "yesterday";
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div className="bg-raised/60 py-2.5">
      <div className="font-display tabular text-[20px] font-bold">{value}</div>
      <div className="text-[11px] text-mute">{label}</div>
    </div>
  );
}
