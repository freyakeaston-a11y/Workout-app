"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Home, Plus, User, Users } from "lucide-react";

const items = [
  { href: "/", label: "Feed", icon: Home },
  { href: "/schedule", label: "Week", icon: CalendarDays },
  { href: "/log", label: "Log", icon: Plus, primary: true },
  { href: "/friends", label: "Friends", icon: Users },
  { href: "/me", label: "Me", icon: User },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 backdrop-blur-xl" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="mx-auto flex max-w-[520px] items-center justify-around px-2 pt-2 pb-2">
        {items.map(({ href, label, icon: Icon, primary }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          if (primary) {
            return (
              <li key={href}>
                <Link href={href} aria-label="Log activity" className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-ink shadow-[0_6px_24px_-6px_rgba(200,246,93,0.6)] transition active:scale-95">
                  <Icon size={24} strokeWidth={2.6} />
                </Link>
              </li>
            );
          }
          return (
            <li key={href}>
              <Link href={href} className={`flex min-w-14 flex-col items-center gap-1 py-1 text-[11px] font-medium ${active ? "text-ink" : "text-mute"}`}>
                <Icon size={22} strokeWidth={active ? 2.4 : 1.8} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
