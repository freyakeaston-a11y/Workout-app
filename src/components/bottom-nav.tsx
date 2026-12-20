"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Home, Plus, User, Users } from "lucide-react";

const items = [
  { href: "/me", label: "Me", icon: User },
  { href: "/feed", label: "Feed", icon: Home },
  { href: "/log", label: "Log", icon: Plus, primary: true },
  { href: "/schedule", label: "Week", icon: CalendarDays },
  { href: "/friends", label: "Friends", icon: Users },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 backdrop-blur-xl" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="mx-auto flex max-w-[520px] items-center justify-around px-2 pt-2 pb-2">
        {items.map(({ href, label, icon: Icon, primary }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          if (primary) {
            return (
              <li key={href}>
                <Link href={href} aria-label="Log activity" className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-accent-ink transition active:scale-95">
                  <Icon size={24} strokeWidth={2.6} />
                </Link>
              </li>
            );
          }
          return (
            <li key={href}>
              <Link href={href} className={`flex min-w-14 flex-col items-center gap-1 py-1 text-[11px] font-medium ${active ? "text-ink" : "text-mute/70"}`}>
                <Icon size={21} strokeWidth={active ? 2.2 : 1.6} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
