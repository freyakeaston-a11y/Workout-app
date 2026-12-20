"use client";
import { useState, useTransition } from "react";
import { CalendarClock } from "lucide-react";
import { completeReminder } from "@/app/actions/planner";

export function ReminderDue({ id, title, due, today }: { id: string; title: string; due: string; today: string }) {
  const [gone, setGone] = useState(false);
  const [, start] = useTransition();
  if (gone) return null;
  const days = Math.round((new Date(due + "T12:00:00Z").getTime() - new Date(today + "T12:00:00Z").getTime()) / 86400000);
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
      <CalendarClock size={17} className="shrink-0 text-accent" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-semibold">{title}</div>
        <div className="text-[12px] text-mute">{days < 0 ? `${-days} day${days === -1 ? "" : "s"} overdue` : days === 0 ? "Due today" : `Due in ${days} day${days === 1 ? "" : "s"}`}</div>
      </div>
      <button className="chip min-h-8 px-3 text-[12px]" onClick={() => { setGone(true); start(() => completeReminder(id, today)); }}>Done</button>
    </div>
  );
}
