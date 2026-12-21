"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { History, Swords, HeartPulse, Utensils, BarChart3, Bell, BookOpen, CalendarClock, CalendarDays, Flag, Home, List, Menu, Settings, Target, X } from "lucide-react";

const LINKS = [
  { href: "/me", label: "Me", icon: Home },
  { href: "/me/day", label: "Past days", icon: History },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/meals", label: "Meals", icon: Utensils },
  { href: "/battle", label: "Battle", icon: Swords },
  { href: "/stats", label: "Stats", icon: BarChart3 },
  { href: "/me/goal", label: "Health goal", icon: HeartPulse },
  { href: "/goals", label: "Goals", icon: Flag },
  { href: "/reminders", label: "Life reminders", icon: CalendarClock },
  { href: "/me/saved", label: "Saved workouts and meals", icon: BookOpen },
  { href: "/me/targets", label: "Targets", icon: Target },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/me/posts", label: "My posts", icon: List },
  { href: "/me/settings", label: "Settings", icon: Settings },
];

export function SideMenu() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  return (
    <>
      <button aria-label="Menu" onClick={() => setOpen(true)} className="flex h-11 w-11 shrink-0 items-center justify-center border border-line bg-card">
        <Menu size={20} />
      </button>
      {/* Rendered on <body>: inside the blurred sticky header, "fixed" would be clipped to the header's box. */}
      {open && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <nav className="absolute inset-y-0 left-0 w-[78%] max-w-[320px] overflow-y-auto border-r border-line bg-card px-3 pb-[calc(env(safe-area-inset-bottom)+16px)] shadow-2xl pt-[calc(env(safe-area-inset-top)+12px)]" style={{ animation: "slide-in 0.18s ease-out" }}>
            <div className="mb-4 flex items-center justify-between px-2">
              <span className="font-display text-[24px] font-bold">Pulse<span className="text-accent">.</span></span>
              <button aria-label="Close" onClick={() => setOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-full text-mute"><X size={20} /></button>
            </div>
            <ul className="space-y-0.5">
              {LINKS.map(({ href, label, icon: Icon }) => {
                const on = href === "/me" ? path === "/me" : path.startsWith(href);
                return (
                  <li key={href}>
                    <Link href={href} className={`flex items-center gap-3 rounded-lg px-3 py-3 text-[15px] font-semibold ${on ? "bg-accent/15 text-ink" : "text-mute"}`}>
                      <Icon size={19} className={on ? "text-accent" : ""} /> {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>,
        document.body,
      )}
    </>
  );
}
