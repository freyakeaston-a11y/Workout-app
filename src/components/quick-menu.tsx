"use client";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, Check, Droplet, Plus, Utensils } from "lucide-react";
import { addWater } from "@/app/actions/day";

export type QuickItem = { key: string; label: string; href: string };

const WATER = [
  { ml: 250, label: "0.25 L" },
  { ml: 500, label: "0.5 L" },
  { ml: 1000, label: "1 L" },
];
const MEALS: QuickItem[] = [
  { key: "breakfast", label: "Breakfast", href: "/log/meal?slot=breakfast" },
  { key: "lunch", label: "Lunch", href: "/log/meal?slot=lunch" },
  { key: "dinner", label: "Dinner", href: "/log/meal?slot=dinner" },
  { key: "snack", label: "Snack", href: "/log/meal?slot=snack" },
  { key: "coffee", label: "Coffee", href: "/log/meal?slot=snack&title=Coffee" },
];

/** The + button: three big buttons (Activity, Water, Meals) spring out, each with its quick buttons around it. */
export function QuickMenu({ activities }: { activities: QuickItem[] }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  return (
    <>
      <button
        aria-label={open ? "Close" : "Add"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-ink text-card transition active:scale-95"
      >
        <Plus size={24} strokeWidth={2.6} className={`transition-transform duration-200 ${open ? "rotate-45" : ""}`} />
      </button>
      {/* In a portal: inside the blurred nav a fixed overlay would be clipped to the nav. It sits under the nav, so + turns into × in place. */}
      {open && createPortal(<Panel activities={activities} close={() => setOpen(false)} />, document.body)}
    </>
  );
}

function Panel({ activities, close }: { activities: QuickItem[]; close: () => void }) {
  return (
    <div className="fixed inset-0 z-[35]" role="dialog" aria-label="Add">
      <button aria-label="Close" onClick={close} className="fade-in absolute inset-0 rounded-none bg-bg/80 backdrop-blur-md" />
      <div className="pointer-events-none absolute inset-x-0 mx-auto max-w-[520px] space-y-5 px-4" style={{ bottom: "calc(env(safe-area-inset-bottom) + 84px)" }}>
        <Cluster delay={0} icon={<Activity size={26} />} label="Activity" href="/hub/activity" tint="var(--color-run)">
          {activities.map((a, i) => <Small key={a.key} href={a.href} label={a.label} delay={60 + i * 30} />)}
        </Cluster>
        <Cluster delay={40} icon={<Droplet size={26} />} label="Water" href="/hub/water" tint="var(--color-swim)">
          {WATER.map((w, i) => <WaterButton key={w.ml} ml={w.ml} label={w.label} delay={100 + i * 30} close={close} />)}
        </Cluster>
        <Cluster delay={80} icon={<Utensils size={24} />} label="Meals" href="/hub/meals" tint="var(--color-meal)">
          {MEALS.map((m, i) => <Small key={m.key} href={m.href} label={m.label} delay={140 + i * 30} />)}
        </Cluster>
      </div>
    </div>
  );
}

function Cluster({ icon, label, href, tint, delay, children }: { icon: React.ReactNode; label: string; href: string; tint: string; delay: number; children: React.ReactNode }) {
  return (
    <div className="pointer-events-auto flex items-center gap-3">
      <Link href={href} className="pop-out flex w-[84px] shrink-0 flex-col items-center gap-1" style={{ animationDelay: `${delay}ms`, ["--from-x" as string]: "40vw", ["--from-y" as string]: "120px" }}>
        <span className="flex h-[68px] w-[68px] items-center justify-center rounded-full text-card shadow-md" style={{ background: tint }}>{icon}</span>
        <span className="text-[13px] font-bold text-ink">{label}</span>
      </Link>
      <div className="flex flex-1 flex-wrap content-center gap-2 py-1">{children}</div>
    </div>
  );
}

function Small({ href, label, delay }: { href: string; label: string; delay: number }) {
  return (
    <Link href={href} className="pop-out flex h-10 items-center rounded-full border border-line bg-card px-3.5 text-[13px] font-semibold shadow-sm active:scale-95" style={{ animationDelay: `${delay}ms`, ["--from-x" as string]: "-60px", ["--from-y" as string]: "0px" }}>
      {label}
    </Link>
  );
}

function WaterButton({ ml, label, delay, close }: { ml: number; label: string; delay: number; close: () => void }) {
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      disabled={pending || done}
      onClick={() =>
        start(async () => {
          setDone(true);
          const r = await addWater(ml).catch(() => ({ error: "offline" }));
          if ("error" in r && r.error) return setDone(false);
          router.refresh();
          setTimeout(close, 450);
        })
      }
      className={`pop-out flex h-10 items-center gap-1 rounded-full border px-3.5 text-[13px] font-semibold shadow-sm active:scale-95 ${done ? "border-swim bg-swim text-card" : "border-line bg-card"}`}
      style={{ animationDelay: `${delay}ms`, ["--from-x" as string]: "-60px", ["--from-y" as string]: "0px" }}
    >
      {done && <Check size={14} />} {done ? `Added ${label}` : `+ ${label}`}
    </button>
  );
}
