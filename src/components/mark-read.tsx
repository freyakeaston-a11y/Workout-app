"use client";
import { useEffect } from "react";
import { markNotificationsRead } from "@/app/actions/social";

export function MarkRead({ hasUnread }: { hasUnread: boolean }) {
  useEffect(() => {
    if (!hasUnread) return;
    const t = setTimeout(() => markNotificationsRead(), 1500);
    return () => clearTimeout(t);
  }, [hasUnread]);
  return null;
}
