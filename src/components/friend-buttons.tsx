"use client";
import { useState, useTransition } from "react";
import { Bell, BellOff, Check, X } from "lucide-react";
import { removeFollower, respondToRequest, sendFollowRequest, setNotify, unfollow } from "@/app/actions/social";

export function FollowButton({ username, state, followeeId, label = "Follow" }: { username: string; state: "none" | "pending" | "accepted"; followeeId?: string; label?: string }) {
  const [s, setS] = useState(state);
  const [pending, start] = useTransition();
  if (s === "accepted") return <span className="text-[13px] text-mute">Following</span>;
  // Follows are instant now; an old "pending" row reads as following.
  if (s === "pending")
    return (
      <button className="h-9 rounded-full bg-raised px-4 text-[13px] font-semibold text-mute" disabled={pending || !followeeId} onClick={() => followeeId && start(async () => { await unfollow(followeeId); setS("none"); })}>
        {followeeId ? "Cancel" : "Requested"}
      </button>
    );
  return (
    <button className="h-9 rounded-full bg-accent px-4 text-[13px] font-bold text-accent-ink" disabled={pending} onClick={() => start(async () => { const r = await sendFollowRequest(username); if (r.ok) setS("accepted"); })}>
      {label}
    </button>
  );
}

export function RequestButtons({ followerId }: { followerId: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      <button aria-label="Decline" disabled={pending} onClick={() => start(() => respondToRequest(followerId, false))} className="flex h-10 w-10 items-center justify-center rounded-full bg-raised text-mute"><X size={18} /></button>
      <button aria-label="Accept" disabled={pending} onClick={() => start(() => respondToRequest(followerId, true))} className="flex h-10 items-center gap-1 rounded-full bg-accent px-4 text-[13px] font-bold text-accent-ink"><Check size={16} /> Accept</button>
    </div>
  );
}

export function NotifyBell({ followeeId, on }: { followeeId: string; on: boolean }) {
  const [v, setV] = useState(on);
  const [, start] = useTransition();
  return (
    <button
      aria-label={v ? "Turn off notifications" : "Turn on notifications"}
      aria-pressed={v}
      onClick={() => { setV(!v); start(() => setNotify(followeeId, !v)); }}
      className={`flex h-10 w-10 items-center justify-center rounded-full ${v ? "bg-accent text-accent-ink" : "bg-raised text-mute"}`}
    >
      {v ? <Bell size={18} /> : <BellOff size={18} />}
    </button>
  );
}

export function RemoveFollowerButton({ followerId }: { followerId: string }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} onClick={() => (confirm ? start(() => removeFollower(followerId)) : setConfirm(true))} className="h-9 rounded-full bg-raised px-3 text-[13px] font-semibold text-mute">
      {confirm ? "Remove?" : "Remove"}
    </button>
  );
}

export function UnfollowButton({ followeeId }: { followeeId: string }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} onClick={() => (confirm ? start(() => unfollow(followeeId)) : setConfirm(true))} className="btn btn-ghost min-h-10 text-[14px]">
      {confirm ? "Tap to unfollow" : "Following"}
    </button>
  );
}
